# ClickTales

A photo booth that runs in the browser: take photos with your camera, add filters, and build albums and collages.

## Credits

This was a team project by [monuwu](https://github.com/monuwu) and [Chahnaa](https://github.com/Chahnaa). This copy started from the [team repository](https://github.com/monuwu/ClickTales), with fixes and tests added since. Chahnaa's work in the team repository includes the email code sign-in.

## Features

- Live camera with filters, photo enhancement and a timer
- Gallery with favourites, albums and downloads
- Collage maker with several layouts
- Sign in with a password or a one-time email code
- Light and dark themes

Built with React, TypeScript, Vite, Tailwind CSS, Express and SQLite.

## Run it

You need [Node.js 22](https://nodejs.org/).

```bash
npm install
npm run dev
```

Open http://localhost:5173. No other setup is needed:

- **Photos and albums** are saved in your browser. Space is limited, so download the ones you want to keep.
- **Email sign-in codes** appear in the terminal.
- **Password sign-in** is a demo that only exists in your browser, so don't use a real password. You can register, or use `demo@clicktales.com` with `demo123`.

To send real emails or store photos online, copy `.env.example` to `.env` and fill it in. For online storage, first run `supabase-schema.sql` in your Supabase project. Never upload `.env`.

## Test it

```bash
npm test
```
