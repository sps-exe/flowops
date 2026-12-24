import { newId, saveItem } from '../utils/shop.js';

// A ready list for a new shop: [English, Hindi, Hinglish], unit, suggested price, type.
export const STARTER = [
  [['Sugar', 'चीनी', 'Cheeni'], 'kg', 45, 'Staples'],
  [['Atta 5 kg', 'आटा 5 किलो', 'Atta 5 kg'], 'bag', 240, 'Staples'],
  [['Rice', 'चावल', 'Chawal'], 'kg', 62, 'Staples'],
  [['Toor dal', 'अरहर दाल', 'Toor dal'], 'kg', 160, 'Staples'],
  [['Salt 1 kg', 'नमक 1 किलो', 'Namak 1 kg'], 'packet', 28, 'Staples'],
  [['Mustard oil 1 L', 'सरसों तेल 1 लीटर', 'Sarson tel 1 L'], 'bottle', 175, 'Oil'],
  [['Tea 250 g', 'चाय 250 ग्राम', 'Chai 250 g'], 'packet', 130, 'Drinks'],
  [['Milk 500 ml', 'दूध 500 मिली', 'Doodh 500 ml'], 'packet', 34, 'Dairy'],
  [['Biscuit', 'बिस्कुट', 'Biscuit'], 'packet', 10, 'Snacks'],
  [['Bath soap', 'नहाने का साबुन', 'Nahane ka sabun'], 'piece', 38, 'Home'],
  [['Washing powder', 'कपड़े धोने का पाउडर', 'Washing powder'], 'packet', 65, 'Home'],
  [['Cold drink 1 L', 'कोल्ड ड्रिंक 1 लीटर', 'Cold drink 1 L'], 'bottle', 70, 'Drinks'],
];

// `picked` holds { i, price, stock } as numbers.
export const starterSteps = (shop, picked, language) => picked.flatMap(({ i, price, stock }) => {
  const [names, unit, , category] = STARTER[i];
  const name = names[['en', 'hi', 'mix'].indexOf(language)] || names[0];
  if (shop.products.some((p) => p.name.toLowerCase() === name.toLowerCase())) return [];
  return saveItem(shop, { id: newId(), name, unit, price, stock, category, costPrice: null, minStock: 5, barcode: '', supplierId: '' });
});
