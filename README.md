# Deep Pocket Waffles

Double-click `index.html` to open the site.

## Set the WhatsApp number

The number is a setting called `WHATSAPP_NUMBER`: the country code, then the number, like 91 followed by ten digits. It is not written in the code, but it does appear in the finished page, because customers need it to reach you.

- On Vercel: Settings, Environment Variables, add `WHATSAPP_NUMBER`, then redeploy.
- On your computer: copy `.env.example` to `.env`, put the number in, then run `npm run build`.

While it is empty, WhatsApp opens with the order written out and the customer has to choose your chat. A number that cannot be right stops the build.

## Change the shop

Names, prices, flavours and toppings are in `src/data.js`. So are your phone, email, address, opening hours, social links and story: each one appears on the page once you fill it in.
Page text is in `index.html`. Colours and layout are in `src/style.css`.

After changing anything in `src`, rebuild:

    npm run build

This also writes the menu and prices into `index.html`, between the `build:` comments. Edit those in `src/data.js`, not there. Or run `npm run dev` and refresh http://localhost:5173 as you work.

If you add a topping or sauce, or change how one looks, run `npm run pictures` after the build. It takes the still pictures in `images/` from the 3D waffle, using Chrome.

## Check it

    npm test

This checks the prices, the order, the WhatsApp message and that every picture exists.

## Put it online

Vercel runs `npm run site`, which builds the page and gathers only the files that go online into `site/`. For any other host, run it yourself and upload that folder. `share.jpg` is the picture people see when the link is shared; if the web address changes, update it in the `og:` lines at the top of `index.html` and in `src/data.js`.
