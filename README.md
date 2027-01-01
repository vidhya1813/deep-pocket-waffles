# Deep Pocket Waffles

Double-click `index.html` to open the site. To put it online, upload `index.html`, `share.jpg` and the `dist` folder. `share.jpg` is the picture people see when the link is shared; if the web address changes, update it in the `og:` lines at the top of `index.html`.

## Change the shop

Names, prices, flavours, toppings and the WhatsApp number are all in `src/data.js`. So are your phone, email, address, opening hours, social links and story: each one appears on the page once you fill it in.
Page text is in `index.html`. Colours and layout are in `src/style.css`.

After changing anything in `src`, rebuild:

    npm run build

This also writes the menu and prices into `index.html`, between the `build:` comments. Edit those in `src/data.js`, not there.

Or run `npm run dev` and refresh http://localhost:5173 as you work.
