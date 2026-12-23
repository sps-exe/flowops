# OneFlow

A phone app for small Indian shops. It makes bills, shows what is running out, and remembers who bought on credit. It keeps working without internet.

**Try it: https://flowops-pi.vercel.app** (press **Open the sample shop**, no account needed)

The **How it works** page there lets you follow one sale, cut the internet between two phones, and repeat the mistakes of the first version.

![A shelf of jars that show how much stock is left, next to a bill for four items](docs/app.webp)

*The sample shop. Its name, items and numbers are made up.*

## Why

In a small shop the sales, the stock and the credit book (khata) often live in a notebook and in the owner's head. At closing time it is hard to say what was sold, what to buy tomorrow and who still has to pay. The internet at the counter is not reliable either, so an app that needs it is no help.

## What it does

- **Sell:** tap an item to put it on the bill, then tap how the customer paid. Loose goods can be sold by weight or by "20 rupees of sugar", and something that is not on the shelf needs only a price
- **Shelf:** every jar is filled to the real stock level, and its label turns red when it is time to buy more
- **Khata:** write a bill in someone's name, take part payments, and send a WhatsApp reminder. It does not accept more money than the person owes
- **Stock:** a shopping list for each supplier, ready to send on WhatsApp. Item lists can be saved and brought in as CSV
- **Totals:** sales, cash that should be in the box, and UPI payments to check, by day, week or month. Profit only counts items with a known buying price, and the page says how much was left out
- Works with barcode scanners that type like a keyboard, and prints bills with the browser or on a small Bluetooth receipt printer
- English, Hindi and Hinglish

## How it works

A shop can be kept in three ways, and all of them run the same code:

| Shop | Where it is kept |
| --- | --- |
| Sample shop | This browser (IndexedDB) |
| My own shop | This browser (IndexedDB), with a file you can save and open on another phone |
| Shop with an account | Firebase, with a copy on each phone for working offline |

Every action becomes a short list of changes such as "2 less sugar" or "₹90 more for Ramesh", never "sugar is now 8". Correcting a count by hand is also sent as a difference. When two phones were offline and connect again, their sales, payments and deliveries add up instead of overwriting each other. Each bill has its own id, so tapping twice still counts once.

A service worker saves all files of one version together, so the app opens without internet. A new version waits until you press **Update now** or close the app, which keeps old and new files from mixing.

| Path | Purpose |
| --- | --- |
| `src/utils/shop.js` | The rules for bills, stock, khata and totals |
| `src/utils/story.js` | Runs those same rules on a copy for the How it works page |
| `src/services/` | Saving in the browser or in Firebase |
| `src/screens/`, `src/parts/` | The pages and the drawn shelf, bill and book |
| `src/utils/text.js` | Every line of text in three languages |
| `firestore.rules` | Lets only the owner read or change a shop |
| `public/sw.js` | Offline files and updates |

Built with React, Vite, Tailwind CSS and Firebase.

## Run it locally

Needs [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/sps-exe/flowops.git
cd flowops
npm install
npm run dev
```

This is enough for the sample shop and a shop kept in the browser.

### Accounts (optional)

1. Create a [Firebase](https://console.firebase.google.com) project with a web app, Firestore, and Email/Password sign-in.
2. Copy `.env.example` to `.env.local` and fill in the values of the web app.
3. Publish the database rules. Without them the data is not protected:

```bash
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules --project your-project-id
```

On a host such as Vercel, add the same variables to the project settings and add the site's address to the authorized domains in Firebase.

## Tests

```bash
npm run lint
npm test
npm run build && npm run test:browser
npm run test:rules
```

`npm test` covers money, stock, khata, two offline phones, dates, CSV files and texts. `npm run test:browser` uses Chrome for a sale, working without internet, an update from the first version and a browser without storage. `npm run test:rules` checks the database rules in the Firestore emulator and needs Java 21. All of them run on every pull request.

## Who made it

Designed and built by [Shaurya Pratap Singh](https://github.com/sps-exe). It started as a group project for the Principles of Design course.

## Limits

- A shop without an account exists only in one browser. Clearing the browser's data deletes it, so save a copy now and then.
- Two phones that are offline at the same time can give two bills the same number. Both bills are kept.
- The helper lock hides the totals and settings on the screen. It is not a security feature.
- Bills do not calculate GST. Prices are taken as the final price.
- The Bluetooth printer needs Chrome or Edge and prints only English letters. Hindi bills can use the normal print button.
