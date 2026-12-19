# PPE Stock Tracker

A web app for tracking personal protective equipment (PPE) on a farm: what is in the store, what condition it is in, and who it has been issued to. It runs on **Google Apps Script** and uses **Google Sheets** as its database.

> This is a cleaned-up demo of a system I built for a flower export farm in Kenya. All data here is sample data.

![Screenshot of the dashboard](dashboard.png)

## The problem

Farm stores issue gumboots, overalls, gloves, spray suits and respirators to hundreds of workers. On paper or in a loose spreadsheet, it is hard to answer simple questions:

- How many usable items are left, and what needs reordering?
- Which items are worn or damaged and should be replaced?
- Who has which spray suit or respirator right now?

## What the app does

- **Stock by condition:** every item is counted as New, Good, Worn or Damaged, plus how many are out with staff.
- **Tagged items:** high-value items like spray suits and respirators are tracked one by one by tag number, so you always know who holds each one.
- **Four types of movement:** receive from supplier, issue to staff, return from staff (with its condition checked), and write off.
- **Reorder alerts:** items with fewer usable units than their reorder level are flagged.
- **Checks before saving:** the app refuses to issue more than is in store, to issue without a name, to reuse a tag number, or to return a tag that was never issued.
- **Roles:** Storekeepers record movements. Only Admins can write items off.
- **CSV export** of the current stock summary.

## How it works

Stock is **never typed in directly**. It is calculated from the transaction log every time, so each number can be traced back to the movements behind it.

| Sheet | What it holds |
|---|---|
| `Items` | The PPE catalogue: ID, name, category, size, whether it is tagged, reorder level |
| `Transactions` | Every movement: type, item, quantity, condition, tag, who it was issued to, who recorded it |
| `Users` | Usernames, roles and salted password hashes |
| `Sessions` | Active login sessions with expiry times |

### Security and reliability

- Passwords are stored as **salted SHA-256 hashes**, never in plain text.
- Login sessions are stored in a sheet and expire after 8 hours.
- All writes go through **LockService**, so two people saving at once cannot overwrite each other.
- Every server call returns a JSON envelope (`{ ok, data | error }`), so errors reach the user as clear messages.

## Tech

Google Apps Script (V8) · Google Sheets · HTML · CSS · JavaScript

## Project structure

```
Code.gs           Web app entry point, setup() and shared helpers
Auth.gs           Password hashing, login, sessions and roles
Inventory.gs      Stock calculation, validation and transactions
Index.html        Page layout
Stylesheet.html   Styles
ClientJs.html     Browser-side logic
appsscript.json   Project settings
dashboard.png     Screenshot
```

## Run it yourself

1. Create a new Google Sheet, then open **Extensions → Apps Script**.
2. Create the `.gs` and `.html` files from this repo with the same names and paste in their contents. In the editor, turn on **Project Settings → Show "appsscript.json"** to edit that file.
3. Select the `setup` function and click **Run**. Approve the permissions. This creates the sheets, sample items, demo users and sample movements.
4. Click **Deploy → New deployment → Web app**, then open the web app link.
5. Sign in with a demo login:
   - Admin: `admin` / `demo-admin`
   - Storekeeper: `store` / `demo-store`

To add real users, run `addUser('username', 'Full Name', 'Storekeeper', 'a-strong-password')` from the editor, and remove the demo users from the `Users` sheet.

## Author

**Denis Njeru**, Data Analyst · [Portfolio](https://demwa23.github.io) · [LinkedIn](https://www.linkedin.com/in/denis-njeru001)

## License

MIT
