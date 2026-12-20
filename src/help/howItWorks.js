/**
 * "How it works" for every TryOn2Buy screen (same shape as Scaleezy Inventory's page help):
 * title, one-line summary, numbered steps ({ b: bold start, t: the rest }) and "Good to know".
 * Button names here must match the screens exactly.
 */
export default {
  studio: {
    title: 'How the Studio works',
    summary: 'Put your garment on a model in about 30 seconds, then keep the look in your Gallery.',
    steps: [
      { b: 'Pick the outfit type at the top.', t: 'Saree, Lehenga, Anarkali, Kurti or Sharara. The photo boxes change to match.' },
      { b: 'Add the garment photos.', t: 'A flat-lay or mannequin photo, one part in each box. Use sample photos to try it first. How to photograph shows what a good photo looks like.' },
      { b: 'Choose a model.', t: 'The tape shows the size each one wears, XS to XXL. For a lehenga, also choose how the dupatta is worn.' },
      { b: 'Press Generate try-on.', t: 'The ticks above the button show what is still missing.' },
      { b: 'Press Save to gallery', t: 'to keep the look. Generate again makes a new one with the same photos.' },
    ],
    good: [
      'Clear, flat, well-lit garment photos give the best result.',
      'A look is only kept after Save to gallery.',
      'On a phone, the Camera button sits inside each photo box.',
      'The eye on the finished picture opens it full size, to zoom in on the drape.',
    ],
  },

  gallery: {
    title: 'How the Gallery works',
    summary: 'Every look you saved, plus demo looks to show customers.',
    steps: [
      { b: 'My looks', t: 'are the ones you saved from the Studio. Demo looks are ready-made examples.' },
      { b: 'Filter by outfit type', t: 'with the buttons above the grid.' },
      { b: 'Tap a look', t: 'to see it full size. Delete removes it from your Gallery.' },
    ],
    good: [
      'Deleting a look cannot be undone.',
      'Your shop page shows your saved looks, so shoppers can try them on with their own photo.',
    ],
  },

  dock: {
    title: 'How the photo dock works',
    summary: 'The shopper photos you are working with, shared across every device signed in to your account.',
    steps: [
      { b: 'Add a photo', t: 'on any screen that asks for the shopper\'s photo. It lands in the dock.' },
      { b: 'Open it on another device', t: 'signed in to the same account. The photo appears there within a few seconds.' },
      { b: 'Tap a photo in the dock', t: 'to use it for the next try-on. The one in use is marked In use.' },
      { b: 'Remove a photo', t: 'with its cross. If another device is using it, you are asked first.' },
    ],
    good: [
      'A photo leaves the dock 20 minutes after it was last used.',
      'Outfits tried keeps the pieces tried on here, on any device. Tap one to open it again.',
      'Photos are only for try-ons in your shop and are never shown to anyone else.',
    ],
  },

  catalog: {
    title: 'How the Catalog works',
    summary: 'Your products with their model photos, ready for customers to try on.',
    steps: [
      { b: 'Add a product', t: 'with Upload at the top: garment photos in, a model photo out.' },
      { b: 'Search or filter', t: 'by name or outfit type.' },
      { b: 'Tap a product', t: 'to see it full size, or delete it with the bin.' },
    ],
    good: [
      'Deleting a product cannot be undone.',
      'Your Business profile (top right) holds the shop details shoppers see.',
    ],
  },

  upload: {
    title: 'How adding a product works',
    summary: 'Turn the garment\'s photos into a model photo for your catalog.',
    steps: [
      { b: 'Pick the outfit type.', t: 'The photo boxes change to match its parts.' },
      { b: 'Add a photo in each box.', t: 'Flat-lay or mannequin photos work best. How to photograph shows how.' },
      { b: 'Press Make model photo.', t: 'It takes about 30 seconds and uses one credit.' },
      { b: 'Save to catalog', t: 'to keep it, or Discard to try again.' },
    ],
    good: [
      'A failed photo gives the credit back.',
      'You can keep the page open while it works.',
    ],
  },

  fitting: {
    title: 'How the fitting screen works',
    summary: 'Show a customer in this product, using their own photo.',
    steps: [
      { b: 'Add the customer\'s photo,', t: 'or pick one from the photo dock.' },
      { b: 'Press the try-on button.', t: 'The look is ready in about 30 seconds.' },
      { b: 'Change the look', t: 'with Background, Sleeves or Neck, then Apply.' },
      { b: 'Swipe between looks', t: 'to compare. The newest is first.' },
    ],
    good: [
      'A full-length photo, standing straight in good light, gives the best result.',
      'The customer\'s face is kept exactly as in their photo.',
    ],
  },

  kiosk: {
    title: 'How the shop kiosk works',
    summary: 'A big screen on your shop floor where shoppers try your pieces on themselves.',
    steps: [
      { b: 'Link your shop from Scaleezy Inventory:', t: 'Settings, then APIs & Services, then Try-On, then Shop-floor kiosk.' },
      { b: 'Choose a 6-digit PIN here', t: 'and press Set up the kiosk.' },
      { b: 'Open the kiosk link on the big screen', t: '(or scan the QR) and type the PIN.' },
      { b: 'Shoppers pick up to 4 pieces,', t: 'take one photo, and see themselves in all of them.' },
    ],
    good: [
      'Staff leave kiosk mode by holding the logo for 3 seconds and typing the PIN.',
      'A new PIN, or Sign out all kiosks, locks every screen until the PIN is typed again.',
      'Try-ons count against your shop\'s monthly allowance in Inventory.',
      'Shopper photos are wiped when they finish, tap Delete, or walk away.',
    ],
  },

  shopper: {
    title: 'How trying it on works',
    summary: 'See yourself in this outfit, using one photo of you.',
    steps: [
      { b: 'Add your photo.', t: 'A full-length photo, standing straight in good light. How to pose shows the way.' },
      { b: 'Press See myself in this.', t: 'It takes about 30 seconds.' },
      { b: 'Change the look', t: 'with Background, Sleeves or Neck: tap an option, then Apply.' },
      { b: 'Try again', t: 'makes a fresh look with the same photo.' },
    ],
    good: [
      'Your photo is used only for your try-on and is never shared.',
      'It stays on this device for a short time so you can try more looks.',
    ],
  },

  shop: {
    title: 'How this shop page works',
    summary: 'The shop\'s looks. Tap one to try it on yourself.',
    steps: [
      { b: 'Tap a look', t: 'you like.' },
      { b: 'Add your photo', t: 'and see yourself in it in about 30 seconds.' },
    ],
    good: ['Your photo is used only for your try-on and is never shared.'],
  },
};
