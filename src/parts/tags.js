import { Cookie, CupSoda, Droplet, Flame, Milk, Package, SprayCan, Wheat } from 'lucide-react';

// A drawn sign and two colours (ink, paper) for each ready kind of item. A typed kind gets the box.
const TAGS = {
  Staples: [Wheat, '#8A5A00', '#FFEDB8'],
  Oil: [Droplet, '#8A4B00', '#FFDFB0'],
  Snacks: [Cookie, '#A3341A', '#FFDDCE'],
  Drinks: [CupSoda, '#0B6152', '#CFF0E4'],
  Dairy: [Milk, '#1D4F91', '#D8E8FF'],
  Home: [SprayCan, '#14606B', '#CFEDF1'],
  Spices: [Flame, '#9B1C1C', '#FFD9D9'],
};

export const tagOf = (category) => TAGS[category] || [Package, '#5B4A2F', '#F1E4C6'];
