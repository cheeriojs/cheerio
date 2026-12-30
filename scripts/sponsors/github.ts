import { graphql as githubGraphQL } from '@octokit/graphql';

import { getTierSlug, type Sponsor, sponsorOverrides } from './sponsor.ts';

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

const SPONSORSHIPS_QUERY = `{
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
}`;

function getMonthsActive(date: string): number {
  const now = new Date();
  const then = new Date(date);
  const months = (now.getFullYear() - then.getFullYear()) * 12;
  return months - then.getMonth() + now.getMonth() + 1;
}

/**
 * Converts a sponsorship to the format that Open Collective's orders get too.
 *
 * @param row - The sponsorship.
 * @returns The sponsor.
 */
function toSponsor(row: GitHubSponsorship | null): Sponsor {
  if (!row?.sponsor) {
    throw new Error('GitHub sponsorship is missing its sponsor.');
  }
  const { sponsor, tier, createdAt } = row;
  const monthlyPrice = tier?.monthlyPriceInDollars ?? 0;

  return {
    createdAt,
    // oxlint-disable-next-line typescript/prefer-nullish-coalescing -- The name can be empty.
    name: sponsor.name || sponsor.login,
    image: `${sponsor.avatarUrl}&s=128`,
    // oxlint-disable-next-line typescript/prefer-nullish-coalescing -- The website can be empty.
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
}

/**
 * Fetches GitHub Sponsors data using the GraphQL API.
 *
 * @param token - A classic token of an admin of the organization.
 * @returns An array of sponsors.
 */
export async function fetchGitHubSponsors(token: string): Promise<Sponsor[]> {
  const { organization } = await githubGraphQL<GitHubResponse>(
    SPONSORSHIPS_QUERY,
    {
      headers: {
        authorization: `token ${token}`,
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

  return nodes.map(toSponsor);
}
