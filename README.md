# Pots: Graham's euro money tracker

A web app for iPhone and iPad, added to the Home Screen from Safari. No App Store.
Data syncs between devices through Supabase, behind your own email and password.

## What's in it

- **Home**: left to spend this month, savings running totals, budget alerts (80% and over), treats, latest spending.
- **Payslip**: type net pay and it sorts itself, same rules as the Payslip Money Sorter workbook (commitments, leftover split PTSB savings / N26). Logging a payslip adds each savings share to its pot.
- **Pots**: savings accounts (bunq, PTSB savings, N26, Credit Union, Kai x2), Monzo 2027 goals (Holiday €1,200, Christmas €600, Car €600, Birthdays €300) with "save per month", and the 52-week €2 challenge from 1 Jan 2027. Type each pot's current balance once under Edit; the app keeps the running total from there.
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
- `chart3d.js`: the 3D charts (our own code, no library; shared with the Naira app in `naira/`)
- `supabase/migrations/`: the database table and its privacy rules

## Set up

1. Run the migration in the Supabase project (SQL editor, or `supabase db push`).
2. Put the project URL and publishable key in `config.js`.
3. Host the folder on any HTTPS static host (GitHub Pages, Netlify).
4. Open it in Safari, create your login, then Share › Add to Home Screen. Do the same on the iPad and sign in.
5. In Supabase › Authentication › Sign In / Providers, turn off "Allow new users to sign up" once your login exists.

When you change app files, bump `VERSION` in `sw.js` so devices pick up the update.

## Naira (Nigerian investments), in `naira/`

A second Home Screen app at `/naira/` (https://grahamokojie1.github.io/pots-money-tracker/naira/), with its own colourful twin icon.
Same login and Supabase table as Pots: its records have kinds starting `ng-` and Pots ignores them.

- **Overview**: total in naira and euro, value per type, 3D allocation doughnut, income received per month, coupons and maturities in the next 90 days, value per provider.
- **Shares**: holdings per stockbroker, paid vs worth today, update price, dividends.
- **Mutual funds**: funds per fund company, unit prices, payouts.
- **Savings bonds**: FGN savings bonds with quarterly coupons worked out from the settlement date; tick each coupon when it lands.
- **Treasury bills** and **Commercial papers**: discount, true yield, days left, maturity ladder, roll over.
- **Settings**: €/₦ rate (typed, or fetched daily from ExchangeRate-API), providers with logos, backup and restore, sample portfolio.

Bump `VERSION` in `naira/sw.js` when Naira files change.
