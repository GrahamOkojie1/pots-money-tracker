# Pots: Graham's euro money tracker

A web app for iPhone and iPad, added to the Home Screen from Safari. No App Store.
Data syncs between devices through Supabase, behind your own email and password.

## What's in it

- **Home**: left to spend this month, savings running totals, budget alerts (80% and over), treats, latest spending.
- **Payslip**: type net pay, or drag the slider to try a month with overtime, and it sorts itself, same rules as the Payslip Money Sorter workbook (commitments, leftover split PTSB savings / N26). Logging a payslip adds each savings share to its pot.
- **Pots**: savings accounts (bunq, PTSB savings, N26, Credit Union, Kai x2), Monzo 2027 goals (Holiday €1,200, Christmas €600, Car €600, Birthdays €300) with "save per month", and the 52-week €2 challenge from 1 Jan 2027, and the 2027 savings challenge: 40 boxes adding up to €10,000, tapped in any order as each amount is saved. Type each pot's current balance once under Edit; the app keeps the running total from there.
- **Treats**: weekly Spending allowance, coffee / takeaways / eating out / snacks this month vs last, small spends under €15.
- **Subs**: subscriptions with their logo, price, how often they renew, and the account or card that pays. Shows the monthly and yearly cost, what's due in the next 30 days and the total per account. Each one has its own reminder (on the day, 1 to 14 days before, or any number you type): it shows on Home and Subs, and **Add all to Calendar** puts repeating Calendar events with alerts on the phone, so you get a notification. Logos: pick a known service, type its website, or upload a picture. Account logos are under Paid from › Account logos. **Mark paid** logs it as spending. The **Side hustles** switch shows Closing Line Cap, KickVector and Tickwit separately, with a 3D doughnut of each hustle's share and 3D columns of what each pays out over the next 12 months.
- **Add**: type it, upload a bank CSV, or snap a receipt (read on the phone, free, with Tesseract).
- **Charts** (chart button, top-right, or Home › Charts), all in 3D: spending by category (doughnut), budget vs actual (columns, limits at the back), monthly spending over 6 or 12 months and pot balances over time (ribbons). Drag a chart sideways to turn it, tap a bar, slice or point for its value, tap a legend name to hide it, double-tap to reset.
- **History** and **Settings** (top-right buttons): change categories, limits, allowance, backup and restore.

## Files

- `index.html`, `styles.css`, `app.js`: the app
- `config.js`: Supabase project URL and publishable key
- `sw.js`, `manifest.webmanifest`, `icons/`: Home Screen app and offline support
- `vendor/supabase.js`: Supabase client (MIT)
- `base.css`, `look.js`: the look both apps share (layout, forms, colour gradients)
- `stage.js`: the shared 3D stage (camera, light, motion, drag and tap); `pots3d.js` draws Pots on it, `naira/naira3d.js` draws Naira
- `vendor/three/` (three.js 0.180.0, MIT) and `vendor/fonts/` (Gabarito, Anybody, Reddit Sans, OFL), kept here so everything opens offline
- `chart3d.js`: the 3D charts (our own code, no library; shared with the Naira app in `naira/`)
- `supabase/migrations/`: the database table and its privacy rules

## Set up

1. Run the migration in the Supabase project (SQL editor, or `supabase db push`).
2. Put the project URL and publishable key in `config.js`.
3. Host the folder on any HTTPS static host (GitHub Pages, Netlify).
4. Open it in Safari, create your login, then Share › Add to Home Screen. Do the same on the iPad and sign in.
5. In Supabase › Authentication › Sign In / Providers, turn off "Allow new users to sign up" once your login exists.

When you change app files, bump `VERSION` in `sw.js` so devices pick up the update. The shared files are saved by both apps, so bump `naira/sw.js` too when one of those changes.

### How the 3D works

`app.js` works out every figure and passes a plain description of the screen to `pots3d.js` or `naira3d.js`, which only draws it. Every figure is also in the lists below. If a browser has no 3D, the apps carry on with the lists.

## Naira (Nigerian investments), in `naira/`

A second Home Screen app at `/naira/` (https://grahamokojie1.github.io/pots-money-tracker/naira/), with its own colourful twin icon.
Same login and Supabase table as Pots: its records have kinds starting `ng-` and Pots ignores them.

- **Overview**: total in naira and euro (the switch at the top picks which one leads), a tower for each type with a block per holding, income received per month, coupons and maturities in the next 90 days, value per provider.
- **Shares**: company logos (files in `naira/logos`, initials when there is none), holdings per stockbroker, paid vs worth today, **live NGX prices** (with your typed price as backup), a slider to try a share price (nothing is saved), dividends, including declared dividends that show on their payment date.
- **Mutual funds**: money market funds as a naira balance (top up, redeem, income distributions, estimated yield, transaction history; type the value from the fund's app now and then and the days between are estimated), other funds as units with a typed price (the SEC only publishes weekly), value per fund company, and regular payout schedules (every month, 3, 6 or 12 months).
- **Savings bonds**: FGN savings bonds with quarterly coupons worked out from the settlement date; tick each coupon when it lands.
- **Treasury bills** and **Commercial papers**: discount, true yield, days left, maturity ladder, roll over.
- **Settings**: €/₦ rate (typed, or fetched daily from ExchangeRate-API), providers with logos, backup and restore, sample portfolio.

- **Payouts calendar** (Overview): every dividend, fund payout, coupon and T-bill/CP maturity from the dates you entered, due now and in the next 90 days. Tap **Received** when the money lands. No bank connection.

### Live share prices

- `supabase/functions/ngx-prices`: edge function that copies all NGX prices from [NGN Market](https://ngnmarket.com) (free API plan) into the table `ng_prices`. It refuses to call NGN Market more than once every 15 minutes in trading hours (6 hours outside them), so the free 3,000 calls a month can't run out.
- `supabase/migrations/20261221_ngx_prices.sql`: the `ng_prices` and `ng_price_status` tables (read-only for signed-in users).
- `supabase/migrations/20261221_ngx_prices_schedule.sql`: pg_cron runs the function every 20 minutes, Mon to Fri 09:00 to 16:00 Lagos time (about 500 calls a month).
- The API key is a Supabase secret named `NGNMARKET_API_KEY` (Edge Functions › Secrets). It is never in the app or this repo.
- Deploy the function with JWT checking off (`supabase functions deploy ngx-prices --no-verify-jwt`).

Bump `VERSION` in `naira/sw.js` when Naira files change.
