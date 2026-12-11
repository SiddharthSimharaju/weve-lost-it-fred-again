// Placeholder rows so the page is not empty before any real posts exist.
// They are written for this demo (not real people's posts), carry no link,
// and the UI labels them as samples. They go through the real parser.

import { parsePost } from './parser.js';

function inDays(n) {
  const d = new Date(Date.now() + n * 86400000);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function sampleListings() {
  const now = new Date();
  const rows = [
    `Selling 2 Fred again.. tickets, Mumbai ${inDays(9)}. ₹7,500 each`,
    `WTB 2 tix Fred again Bangalore ${inDays(12)}, will pay ₹8k each`,
    `Can't make it, have 4 extra Fred again tickets Delhi ${inDays(14)}`,
    `Looking for 1 ticket Fred again Pune ${inDays(16)}`,
    `Anyone selling Fred again tickets in Hyderabad? Need two for ${inDays(18)}`,
    `Selling a pair of Fred again tickets Mumbai ${inDays(10)}, 6k each`,
    `Need 3 Fred again tickets Goa ${inDays(20)}`,
    `Selling 2 Fred again tickets Chennai ${inDays(22)}`,
  ];
  return rows
    .map((text, i) => {
      const postedAt = new Date(now.getTime() - i * 3600000).toISOString();
      const parsed = parsePost(text, postedAt);
      return parsed && { id: `sample-${i}`, ...parsed, text, url: null, author: null, postedAt, source: 'sample' };
    })
    .filter(Boolean);
}
