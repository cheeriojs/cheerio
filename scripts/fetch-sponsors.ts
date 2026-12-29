/**
 * @file Script To fetch sponsor data from Open Collective and GitHub.
 *
 *   Adapted from
 *   https://github.com/eslint/website/blob/230e73457dcdc2353ad7934e876a5a222a17b1d7/_tools/fetch-sponsors.js.
 */
/* oxlint-disable typescript/prefer-nullish-coalescing, oxc/no-map-spread -- GitHub's empty names and website URLs fall back too, and each sponsor object is built in the same map call. */
import * as fs from 'node:fs/promises';

import ImgixClient from '@imgix/js-core';
import { graphql as githubGraphQL } from '@octokit/graphql';
import { request } from 'undici';

type Tier = 'headliner' | 'sponsor' | 'professional' | 'backer';

interface Sponsor {
  /** Open Collective does not promise a creation date for an order. */
  createdAt: string | null;
  name: string;
  image: string;
  /** Sponsors that never set a website on their profile have no URL. */
  url: string | null;
  /** GitHub sponsors are users or organizations; Open Collective has more kinds. */
  type: OpenCollectiveAccountType;
  monthlyDonation: number;
  totalDonations: number;
  source: 'github' | 'opencollective' | 'manual';
  tier: Tier | null;
}

/** A fetched sponsor, before an override can supply a missing logo. */
type FetchedSponsor = Omit<Sponsor, 'image'> & { image: string | null };

/** An amount of money, as Open Collective reports it. */
interface OpenCollectiveAmount {
  value: number | null;
}

/** The kinds of account Open Collective has. */
type OpenCollectiveAccountType =
  | 'BOT'
  | 'COLLECTIVE'
  | 'EVENT'
  | 'FUND'
  | 'INDIVIDUAL'
  | 'ORGANIZATION'
  | 'PLATFORM'
  | 'PROJECT'
  | 'VENDOR';

/** The account an order comes from, with the fields the query selects. */
interface OpenCollectiveAccount {
  slug: string;
  name: string | null;
  website: string | null;
  imageUrl: string | null;
  type: OpenCollectiveAccountType;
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

/** A sponsorship, with the fields the GitHub query selects. */
interface GitHubSponsorship {
  sponsor: {
    name: string | null;
    login: string;
    avatarUrl: string;
    url: string;
    websiteUrl: string | null;
    /** Only selected on users, so it is missing for organizations. */
    isViewer?: boolean;
  } | null;
  tier: { monthlyPriceInDollars: number } | null;
  createdAt: string;
}

/** The response to the GitHub query. */
interface GitHubResponse {
  organization: {
    sponsorshipsAsMaintainer: {
      totalCount: number;
      nodes: (GitHubSponsorship | null)[] | null;
    };
  } | null;
}

const tierSponsors: Record<Tier, Sponsor[]> = {
  headliner: [
    // Some sponsors are manually added here.
    {
      createdAt: '2022-06-24',
      name: 'Github',
      image: 'https://avatars.githubusercontent.com/github',
      url: 'https://github.com/',
      type: 'ORGANIZATION',
      monthlyDonation: 0,
      totalDonations: 0,
      source: 'manual',
      tier: 'headliner',
    },
    {
      createdAt: '2018-05-02',
      name: 'AirBnB',
      image: 'https://avatars.githubusercontent.com/airbnb',
      url: 'https://www.airbnb.com/',
      type: 'ORGANIZATION',
      monthlyDonation: 0,
      totalDonations: 0,
      source: 'manual',
      tier: 'headliner',
    },
  ],
  sponsor: [],
  professional: [],
  backer: [],
};

const { CHEERIO_SPONSORS_GITHUB_TOKEN, IMGIX_TOKEN } = process.env;

if (!CHEERIO_SPONSORS_GITHUB_TOKEN) {
  throw new Error('Missing CHEERIO_SPONSORS_GITHUB_TOKEN.');
}

/*
 * Node loads the package's CommonJS build, which exports the class itself, but
 * its types declare the class as an ES module default export.
 */
const Imgix = ImgixClient as unknown as typeof ImgixClient.default;
const imgix = new Imgix({
  domain: 'humble.imgix.net',
  secureURLToken: IMGIX_TOKEN,
});

/**
 * Returns the tier ID for a given donation amount.
 *
 * @param monthlyDonation - The monthly donation in dollars.
 * @returns The ID of the tier the donation belongs to.
 */
function getTierSlug(monthlyDonation: number): Tier | null {
  if (monthlyDonation >= 250) {
    return 'headliner';
  }

  if (monthlyDonation >= 100) {
    return 'sponsor';
  }

  if (monthlyDonation >= 25) {
    return 'professional';
  }

  if (monthlyDonation >= 5) {
    return 'backer';
  }

  return null;
}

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
 * Fetch order data from Open Collective using the GraphQL API.
 *
 * @returns An array of sponsors.
 */
// oxlint-disable-next-line max-statements, max-lines-per-function -- Longer than the limits before they were set.
async function fetchOpenCollectiveSponsors(): Promise<FetchedSponsor[]> {
  const endpoint = 'https://api.opencollective.com/graphql/v2';

  const query = `{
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

  const { body } = await request(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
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

  // The highest monthly amount each account currently pays via active orders.
  const activeAmounts = new Map<string, number>();

  for (const order of activeNodes) {
    const { slug } = order.fromAccount;
    const amount = Math.max(
      activeAmounts.get(slug) ?? 0,
      getMonthlyAmount(order),
    );
    activeAmounts.set(slug, amount);
  }

  /*
   * A cancelled recurring order has still paid for its current period, so keep
   * the sponsor listed until that period is over. Per account, the highest paid
   * order wins — including over a smaller active order the sponsor switched to.
   */
  const stillPaid = new Map<
    string,
    { order: AccountOrder; paidUntil: number }
  >();

  for (const order of cancelledNodes) {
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

  const orders = activeNodes.filter(
    (order) => !stillPaid.has(order.fromAccount.slug),
  );

  for (const { order } of stillPaid.values()) {
    orders.push(order);
  }

  return orders.map((order): FetchedSponsor => {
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
  });
}

function getMonthsActive(date: string): number {
  const now = new Date();
  const then = new Date(date);
  const months = (now.getFullYear() - then.getFullYear()) * 12;
  return months - then.getMonth() + now.getMonth() + 1;
}

/**
 * Fetches GitHub Sponsors data using the GraphQL API.
 *
 * @returns An array of sponsors.
 */
async function fetchGitHubSponsors(): Promise<Sponsor[]> {
  const { organization } = await githubGraphQL<GitHubResponse>(
    `{
      organization(login: "cheeriojs") {
        sponsorshipsAsMaintainer(first: 100) {
          totalCount
          nodes {
            sponsor: sponsorEntity {
              ... on User {
                name
                login
                avatarUrl
                url
                websiteUrl
                isViewer
              }
              ... on Organization {
                name
                login
                avatarUrl
                url
                websiteUrl
                viewerCanAdminister
              }
            }
            tier {
              monthlyPriceInDollars
            }
            createdAt
          }
        }
      }
    }
    `,
    {
      headers: {
        authorization: `token ${CHEERIO_SPONSORS_GITHUB_TOKEN}`,
      },
    },
  );

  const page = organization?.sponsorshipsAsMaintainer;
  if (!page?.nodes) {
    throw new Error('GitHub response is missing its sponsorship list.');
  }
  const { nodes, totalCount } = page;

  // Fail loudly instead of silently dropping sponsors once a page is not enough.
  if (nodes.length < totalCount) {
    throw new Error('GitHub sponsorships exceed one page; add pagination.');
  }

  /*
   * GitHub only reveals a sponsorship's tier to an admin of the sponsored
   * organization, and only via a classic or OAuth token. Any other token (such
   * as the workflow's `GITHUB_TOKEN`, or a fine-grained token) gets `null` for
   * every tier, which would silently drop all GitHub sponsors.
   */
  if (nodes.length > 0 && nodes.every((row) => row?.tier === null)) {
    throw new Error(
      'GitHub returned no sponsorship tiers. CHEERIO_SPONSORS_GITHUB_TOKEN must be a classic token from a cheeriojs admin with the read:org and read:user scopes.',
    );
  }

  // Return an array in the same format as Open Collective
  return nodes.map((row): Sponsor => {
    if (!row?.sponsor) {
      throw new Error('GitHub sponsorship is missing its sponsor.');
    }
    const { sponsor, tier, createdAt } = row;
    const monthlyPrice = tier?.monthlyPriceInDollars ?? 0;

    return {
      createdAt,
      name: sponsor.name || sponsor.login,
      image: `${sponsor.avatarUrl}&s=128`,
      url: sponsor.websiteUrl || sponsor.url,
      type:
        // Workaround to get the type — fetch a field that only exists on users.
        sponsor.isViewer === undefined ? 'ORGANIZATION' : 'INDIVIDUAL',
      monthlyDonation: monthlyPrice * 100,
      totalDonations: getMonthsActive(createdAt) * monthlyPrice * 100,
      source: 'github',
      tier: getTierSlug(monthlyPrice),
      // Display names can change, so match GitHub overrides by login.
      ...sponsorOverrides.get(sponsor.login),
    };
  });
}

async function fetchSponsors(): Promise<FetchedSponsor[]> {
  const results = await Promise.all([
    fetchOpenCollectiveSponsors(),
    fetchGitHubSponsors(),
  ]);

  return results.flat();
}

/*
 * Remove sponsors from lower tiers that have individual accounts,
 * but are clearly orgs.
 */
const MISLABELED_ORGS =
  /[ck]as[iy]+no|bet$|poker|gambling|coffee|tuxedo|(?:ph|f)oto/iu;

const README_PATH = new URL('../Readme.md', import.meta.url);
const JSON_PATH = new URL('../website/sponsors.json', import.meta.url);

const SECTION_START_BEGINNING = '<!-- BEGIN SPONSORS:';
const SECTION_START_END = '-->';
const SECTION_END = '<!-- END SPONSORS -->';

/*
 * Sponsors whose profile is missing a link or logo, or points somewhere other
 * than what they asked to have listed.
 */
/*
 * Extra imgix parameters, for logos that need cropping before they fit the
 * square slot the README gives them.
 */
const imgixOverrides = new Map([
  // Crop the wordmark down to just the mark on its left.
  ['Rapidproxy', { rect: '0,0,92,92' }],
]);

const sponsorOverrides = new Map<string, Partial<Sponsor>>([
  ['Vasy Kafidoff', { url: 'https://kafidoff.com' }],
  [
    'ScrapingBee',
    {
      url: 'https://www.scrapingbee.com/?utm_source=sponsorships&utm_medium=backlinks&utm_campaign=cheerio_js_org',
    },
  ],
  [
    // Sponsors through a staff member's GitHub account.
    'Alex-Byteful',
    {
      name: 'Byteful',
      url: 'https://byteful.com/?utm_source=github&utm_medium=github-sponsor&utm_campaign=cheerio_github_sponsor',
      image: 'https://byteful.com/apple-touch-icon.png',
    },
  ],
  [
    'Rapidproxy',
    {
      url: 'https://www.rapidproxy.io/?ref=cheerio',
      image:
        'https://www.rapidproxy.io/static/rapidproxy/images/hd_ft_public/rapidproxy_logo.webp',
    },
  ],
]);

const sponsors = await fetchSponsors();

// Actions logs are public, so leave out what each sponsor pays.
console.log(
  'Received sponsors:',
  sponsors.map(({ name, source, tier }) => ({ name, source, tier })),
);

// Remove sponsors that are already in the pre-populated headliners
for (let i = 0; i < sponsors.length; i++) {
  if (
    tierSponsors.headliner.every((sponsor) => sponsor.url !== sponsors[i].url)
  ) {
    continue;
  }

  sponsors.splice(i, 1);
  i--;
}

sponsors.sort(
  (a, b) => Date.parse(a.createdAt ?? '') - Date.parse(b.createdAt ?? ''),
);

// Process into a useful format
for (const sponsor of sponsors) {
  if (
    !sponsor.tier || // Always skip if sponsor has no tier (e.g., donation < $5)
    // OR if it's a 'professional' or 'backer' tier AND meets specific filtering criteria
    ((sponsor.tier === 'professional' || sponsor.tier === 'backer') &&
      (sponsor.type === 'ORGANIZATION' ||
        MISLABELED_ORGS.test(sponsor.name) ||
        (sponsor.url !== null && MISLABELED_ORGS.test(sponsor.url))))
  ) {
    continue;
  }

  Object.assign(sponsor, sponsorOverrides.get(sponsor.name));

  // Both the README and the website show every listed sponsor by its logo.
  const { image } = sponsor;

  if (image === null) {
    throw new Error(`Sponsor ${sponsor.name} has no image.`);
  }

  tierSponsors[sponsor.tier].push({ ...sponsor, image });
}

for (const tier of Object.values(tierSponsors)) {
  // Sort order based on total donations
  tier.sort((a: Sponsor, b: Sponsor) => b.totalDonations - a.totalDonations);

  // Set all donations to 0 before writing to JSON
  for (const sponsor of tier) {
    sponsor.monthlyDonation = 0;
    sponsor.totalDonations = 0;
  }
}

// Write sponsors.json
await fs.writeFile(
  JSON_PATH,
  `${JSON.stringify(tierSponsors, null, 2)}\n`,
  'utf8',
);

// Prepend professionals to backers for now
tierSponsors.backer.unshift(...tierSponsors.professional);

let readme = await fs.readFile(README_PATH, 'utf8');

const TIER_IMAGE_SIZES: Record<Tier, number> = {
  headliner: 128,
  sponsor: 64,
  professional: 64,
  backer: 48,
};

for (let sectionStartIndex = 0; ;) {
  sectionStartIndex = readme.indexOf(
    SECTION_START_BEGINNING,
    sectionStartIndex,
  );

  if (sectionStartIndex < 0) break;

  sectionStartIndex += SECTION_START_BEGINNING.length;

  const sectionStartEndIndex = readme.indexOf(
    SECTION_START_END,
    sectionStartIndex,
  );
  const sectionName = readme
    .slice(sectionStartIndex, sectionStartEndIndex)
    .trim() as Tier;

  const sectionContentStart = sectionStartEndIndex + SECTION_START_END.length;

  const sectionEndIndex = readme.indexOf(SECTION_END, sectionContentStart);

  const afterSponsors = tierSponsors[sectionName].length > 0 ? '\n\n' : '';

  readme = `${readme.slice(0, sectionContentStart)}\n\n${tierSponsors[
    sectionName
  ]
    .map((s: Sponsor) => {
      const size = TIER_IMAGE_SIZES[s.tier ?? sectionName];
      // Display each sponsor's image in the README, linked if they have a URL.
      const image = `<img height="${size}px" width="${size}px" src="${imgix.buildURL(
        s.image,
        {
          w: size,
          h: size,
          fit: 'fillmax',
          fill: 'solid',
          ...imgixOverrides.get(s.name),
        },
      )}" title="${s.name}" alt="${s.name}">`;

      // Without a link, close nothing, so Markdown still reads the line as HTML.
      return s.url === null
        ? image
        : `<a href="${s.url}" target="_blank" rel="noopener noreferrer">
            ${image}</img>
          </a>`;
    })
    .join('\n')}${afterSponsors}${readme.slice(sectionEndIndex)}`;
}

await fs.writeFile(README_PATH, readme, {
  encoding: 'utf8',
});
