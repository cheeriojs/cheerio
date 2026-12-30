/**
 * @file Script To fetch sponsor data from Open Collective and GitHub.
 *
 *   Adapted from
 *   https://github.com/eslint/website/blob/230e73457dcdc2353ad7934e876a5a222a17b1d7/_tools/fetch-sponsors.js.
 */
import * as fs from 'node:fs/promises';

import ImgixClient from '@imgix/js-core';

import { fetchGitHubSponsors } from './sponsors/github.ts';
import { fetchOpenCollectiveSponsors } from './sponsors/open-collective.ts';
import {
  type FetchedSponsor,
  type Sponsor,
  sponsorOverrides,
  type Tier,
} from './sponsors/sponsor.ts';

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

async function fetchSponsors(token: string): Promise<FetchedSponsor[]> {
  const results = await Promise.all([
    fetchOpenCollectiveSponsors(),
    fetchGitHubSponsors(token),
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
 * Extra imgix parameters, for logos that need cropping before they fit the
 * square slot the README gives them.
 */
const imgixOverrides = new Map([
  // Crop the wordmark down to just the mark on its left.
  ['Rapidproxy', { rect: '0,0,92,92' }],
]);

const sponsors = await fetchSponsors(CHEERIO_SPONSORS_GITHUB_TOKEN);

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
