export type Tier = 'headliner' | 'sponsor' | 'professional' | 'backer';

export interface Sponsor {
  /** Open Collective does not promise a creation date for an order. */
  createdAt: string | null;
  name: string;
  image: string;
  /** Sponsors that never set a website on their profile have no URL. */
  url: string | null;
  /** GitHub sponsors are users or organizations; Open Collective has more kinds. */
  type: SponsorType;
  monthlyDonation: number;
  totalDonations: number;
  source: 'github' | 'opencollective' | 'manual';
  tier: Tier | null;
}

/** A fetched sponsor, before an override can supply a missing logo. */
export type FetchedSponsor = Omit<Sponsor, 'image'> & { image: string | null };

/** The kinds of account Open Collective has. */
export type SponsorType =
  | 'BOT'
  | 'COLLECTIVE'
  | 'EVENT'
  | 'FUND'
  | 'INDIVIDUAL'
  | 'ORGANIZATION'
  | 'PLATFORM'
  | 'PROJECT'
  | 'VENDOR';

/**
 * Returns the tier ID for a given donation amount.
 *
 * @param monthlyDonation - The monthly donation in dollars.
 * @returns The ID of the tier the donation belongs to.
 */
export function getTierSlug(monthlyDonation: number): Tier | null {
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
 * Sponsors whose profile is missing a link or logo, or points somewhere other
 * than what they asked to have listed.
 */
export const sponsorOverrides: ReadonlyMap<string, Partial<Sponsor>> = new Map([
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
