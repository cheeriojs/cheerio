import { request } from 'undici';

import {
  type FetchedSponsor,
  getTierSlug,
  type SponsorType,
} from './sponsor.ts';

/** An amount of money, as Open Collective reports it. */
interface OpenCollectiveAmount {
  value: number | null;
}

/** The account an order comes from, with the fields the query selects. */
interface OpenCollectiveAccount {
  slug: string;
  name: string | null;
  website: string | null;
  imageUrl: string | null;
  type: SponsorType;
}

/** A transaction of a cancelled order, with the fields the query selects. */
interface OpenCollectiveTransaction {
  kind: string | null;
  type: string;
  isRefund: boolean | null;
  isRefunded: boolean | null;
  amount: OpenCollectiveAmount;
  createdAt: string | null;
}

/** An order, with the fields the query's `SponsorOrder` fragment selects. */
interface OpenCollectiveOrder {
  createdAt: string | null;
  lastChargedAt: string | null;
  fromAccount: OpenCollectiveAccount | null;
  amount: OpenCollectiveAmount;
  tier: { slug: string | null } | null;
  frequency: 'MONTHLY' | 'YEARLY' | 'ONETIME' | null;
  totalDonations: OpenCollectiveAmount;
  /** Only selected for cancelled orders. */
  transactions?: (OpenCollectiveTransaction | null)[];
}

/** An order whose account is known, so it can be listed. */
type AccountOrder = OpenCollectiveOrder & {
  fromAccount: OpenCollectiveAccount;
};

/**
 * Checks whether an order is present and comes from a known account.
 *
 * @param order - The order.
 * @returns Whether the order has an account.
 */
function hasAccount(order: OpenCollectiveOrder | null): order is AccountOrder {
  return order !== null && order.fromAccount !== null;
}

/** One page of orders. */
interface OpenCollectiveOrders {
  totalCount: number | null;
  nodes: (OpenCollectiveOrder | null)[] | null;
}

/** The response to the Open Collective query. */
interface OpenCollectiveResponse {
  data?: {
    account: {
      active: OpenCollectiveOrders;
      cancelled: OpenCollectiveOrders;
    } | null;
  } | null;
}

const ENDPOINT = 'https://api.opencollective.com/graphql/v2';

const ORDERS_QUERY = `{
  account(slug: "cheerio") {
    active: orders(status: [ACTIVE], filter: INCOMING, limit: 1000) {
      totalCount
      nodes {
        ...SponsorOrder
      }
    }
    cancelled: orders(status: [CANCELLED], filter: INCOMING, limit: 1000) {
      totalCount
      nodes {
        ...SponsorOrder
        transactions {
          kind
          type
          isRefund
          isRefunded
          amount {
            value
          }
          createdAt
        }
      }
    }
  }
}

fragment SponsorOrder on Order {
  createdAt
  lastChargedAt
  fromAccount {
    slug
    name
    website
    imageUrl
    type
  }
  amount {
    value
  }
  tier {
    slug
  }
  frequency
  totalDonations {
    value
  }
}`;

/**
 * Returns when a recurring charge stops covering its sponsor, clamping the day
 * to the end of shorter months (e.g. Jan 31 + 1 month is Feb 28, not Mar 3).
 *
 * @param chargedAt - When the order was last charged.
 * @param months - The length of the billing period in months.
 * @returns The end of the paid period, in milliseconds since the epoch.
 */
function getPaidUntil(chargedAt: string, months: number): number {
  const date = new Date(chargedAt);
  const day = date.getUTCDate();

  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);

  const lastDay = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();

  date.setUTCDate(Math.min(day, lastDay));

  return date.getTime();
}

/**
 * Returns an order's latest charge, unless it was refunded. Rejected
 * contributions are refunded and cancelled, and must not keep their listing.
 *
 * @param order - The order, including its transactions.
 * @returns The latest charge that still stands, if any.
 */
function getLastKeptCharge(
  order: OpenCollectiveOrder,
): OpenCollectiveTransaction | undefined {
  const transactions = order.transactions ?? [];
  let lastCharge: OpenCollectiveTransaction | undefined;

  for (const transaction of transactions) {
    // A missing transaction could be the refund, so don't guess.
    if (transaction === null) {
      throw new Error('An Open Collective order has a missing transaction.');
    }

    if (
      transaction.kind === 'CONTRIBUTION' &&
      transaction.type === 'CREDIT' &&
      !transaction.isRefund &&
      (!lastCharge ||
        (transaction.createdAt !== null &&
          lastCharge.createdAt !== null &&
          transaction.createdAt > lastCharge.createdAt))
    ) {
      lastCharge = transaction;
    }
  }

  return lastCharge?.isRefunded ? undefined : lastCharge;
}

/**
 * Returns the monthly amount, in dollars, of an Open Collective order.
 *
 * @param order - The order.
 * @returns The monthly amount.
 */
function getMonthlyAmount(order: OpenCollectiveOrder): number {
  const value = order.amount.value ?? 0;
  return order.frequency === 'YEARLY' ? value / 12 : value;
}

/**
 * Fetches the active and the cancelled orders.
 *
 * @returns The orders by status.
 */
async function fetchOrders(): Promise<{
  active: AccountOrder[];
  cancelled: (OpenCollectiveOrder | null)[];
}> {
  const { body } = await request(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: ORDERS_QUERY }),
  });

  const payload = (await body.json()) as OpenCollectiveResponse;

  const account = payload.data?.account;
  const activeNodes = account?.active.nodes;
  const cancelledNodes = account?.cancelled.nodes;

  if (!account || !activeNodes || !cancelledNodes) {
    throw new Error('Open Collective returned no orders.');
  }

  // Fail loudly instead of silently dropping sponsors once a page is not enough.
  if (
    activeNodes.length < (account.active.totalCount ?? 0) ||
    cancelledNodes.length < (account.cancelled.totalCount ?? 0)
  ) {
    throw new Error('Open Collective orders exceed one page; add pagination.');
  }

  // Every active order is listed, so it needs an account to link to.
  if (!activeNodes.every(hasAccount)) {
    throw new Error('An active Open Collective order has no account.');
  }

  return { active: activeNodes, cancelled: cancelledNodes };
}

/**
 * Finds the highest monthly amount each account currently pays.
 *
 * @param orders - The active orders.
 * @returns The amounts by account slug.
 */
function getActiveAmounts(orders: AccountOrder[]): Map<string, number> {
  const activeAmounts = new Map<string, number>();

  for (const order of orders) {
    const { slug } = order.fromAccount;
    const amount = Math.max(
      activeAmounts.get(slug) ?? 0,
      getMonthlyAmount(order),
    );
    activeAmounts.set(slug, amount);
  }

  return activeAmounts;
}

/**
 * Finds the cancelled recurring orders that have still paid for their current
 * period, so that their sponsors stay listed until it is over. Per account, the
 * highest paid order wins — including over a smaller active order the sponsor
 * switched to.
 *
 * @param orders - The cancelled orders.
 * @param activeAmounts - The monthly amounts of the active orders, by account slug.
 * @returns The orders by account slug.
 */
function getStillPaid(
  orders: (OpenCollectiveOrder | null)[],
  activeAmounts: Map<string, number>,
): Map<string, { order: AccountOrder; paidUntil: number }> {
  const stillPaid = new Map<
    string,
    { order: AccountOrder; paidUntil: number }
  >();

  for (const order of orders) {
    // A missing order could still be paid for, so don't drop it silently.
    if (order === null) {
      throw new Error('A cancelled Open Collective order is missing.');
    }

    if (!hasAccount(order)) {
      continue;
    }

    const { slug } = order.fromAccount;
    const months =
      order.frequency === 'MONTHLY' ? 1 : order.frequency === 'YEARLY' ? 12 : 0;

    if (!order.lastChargedAt || months === 0) {
      continue;
    }

    const paidUntil = getPaidUntil(order.lastChargedAt, months);

    const charge = paidUntil > Date.now() && getLastKeptCharge(order);

    if (!charge) {
      continue;
    }

    // Recognize the amount that was actually charged, not a later edit.
    order.amount = charge.amount;

    const amount = getMonthlyAmount(order);
    const current = stillPaid.get(slug);
    const currentAmount = current ? getMonthlyAmount(current.order) : -1;

    if (
      amount <= (activeAmounts.get(slug) ?? -1) ||
      amount < currentAmount ||
      (amount === currentAmount && paidUntil <= current!.paidUntil)
    ) {
      continue;
    }

    stillPaid.set(slug, { order, paidUntil });
  }

  return stillPaid;
}

/**
 * Converts an order to a sponsor.
 *
 * @param order - The order.
 * @returns The sponsor who placed it.
 */
function toSponsor(order: AccountOrder): FetchedSponsor {
  const { slug, name, website, imageUrl, type } = order.fromAccount;
  const donation = (order.amount.value ?? 0) * 100;
  const monthlyDonation =
    order.frequency === 'YEARLY' ? Math.round(donation / 12) : donation;
  const totalDonations = order.totalDonations.value ?? 0;

  return {
    createdAt: order.createdAt,
    name: name ?? slug,
    url: website,
    image: imageUrl,
    type,
    monthlyDonation,
    totalDonations: totalDonations * 100,
    source: 'opencollective',
    tier: getTierSlug(Math.min(monthlyDonation / 100, totalDonations)),
  };
}

/**
 * Fetch order data from Open Collective using the GraphQL API.
 *
 * @returns An array of sponsors.
 */
export async function fetchOpenCollectiveSponsors(): Promise<FetchedSponsor[]> {
  const { active, cancelled } = await fetchOrders();
  const stillPaid = getStillPaid(cancelled, getActiveAmounts(active));

  const orders = active.filter(
    (order) => !stillPaid.has(order.fromAccount.slug),
  );

  for (const { order } of stillPaid.values()) {
    orders.push(order);
  }

  return orders.map(toSponsor);
}
