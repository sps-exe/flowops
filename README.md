# OneFlow

A phone app for small Indian shops. It makes bills, shows what is running out, and remembers who bought on credit. It keeps working without internet.

**Try it: https://flowops-pi.vercel.app** (press **Try a sample shop**, no account needed)

![The bill screen of the sample shop](docs/app.png)

*The sample shop. Its name, items and numbers are made up.*

![On a computer the app stands on a shop counter, with things to try and a QR code](docs/desktop.png)

*On a computer: a shop counter at night, three things to try and a code that opens it on your phone.*

## Why

In a small shop the sales, the stock and the credit book (khata) often live in a notebook and in the owner's head. At closing time it is hard to say what was sold, what to buy tomorrow and who still has to pay. The internet at the counter is not reliable either, so an app that needs it is no help.

## What it does

- **Start:** pick English, Hindi or Hinglish, sign up with the shop's name, then a short setup with a ready list of common items and a three step tour
- **Bill:** quick items as coloured price tags, search or barcode, loose goods by weight or rupees, customer name, UPI, Cash, Khata or Card, optional 5% GST, a slip that prints out with a PAID, UPI or KHATA stamp, WhatsApp and printed receipts
- **Rush mode:** a dark full screen for making bills fast, with a timer, the money taken in this rush, a bill streak, today's count and running-out warnings
- **Khata:** who owes what, part payments, WhatsApp reminders and who to ask first
- **Stock:** total, low and finished items, fast and slow movers, types, suppliers, reorder on WhatsApp and Excel (CSV) lists
- **Hisaab:** profit, margin, daily goal, how people paid, best sellers, summary to WhatsApp or PDF
- **Register:** type the sales, expenses and stock you wrote in a notebook
- **Settings:** shop profile, helper lock with your own PIN, reminders and auto Rush mode (while the app is open), backup, reset

## How it looks

A striped shop awning sits on top of every screen and on the app icon. Items look like shelf price tags, each kind with its own colour and drawing. Every save says what happened. If the phone is set to reduce motion, nothing moves. The fonts (Baloo 2 and Inter, Open Font License) are part of the app, so it looks the same without internet.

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
| `src/services/` | Saving in the browser or in Firebase |
| `src/screens/`, `src/parts/` | The screens and shared pieces |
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
npm run test:browser
npm run test:rules
```

`npm test` covers money, stock, khata, two offline phones, dates, CSV files and texts. `npm run test:browser` uses Chrome for sign up and setup (against a pretend Firebase), billing, Rush mode, the helper lock, every screen at 320 px, working without internet, an update from the first version and a browser without storage. `npm run test:rules` checks the database rules in the Firestore emulator and needs Java 21. All of them run on every pull request.

## Who made it

Designed and built by [Shaurya Pratap Singh](https://github.com/sps-exe). It started as a group project for the Principles of Design course.

## Limits

- A shop without an account exists only in one browser. Clearing the browser's data deletes it, so save a copy now and then.
- Two phones that are offline at the same time can give two bills the same number. Both bills are kept.
- The helper lock hides the totals and settings on the screen. It is not a security feature.
- GST is a single 5% switch added on top of the bill, not per item rates.
- Reminders only work while the app is open. Sending them when it is closed needs a push server.
- The Bluetooth printer needs Chrome or Edge and prints only English letters. Hindi bills can use the normal print button.
