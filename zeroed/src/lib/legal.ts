// The words of the Privacy Policy, Terms of Service and data deletion page.
// Keep them true to what the app does: change them in the same commit as any
// change to what is collected, where it is stored, or who processes it.

export const OWNER = 'Waleed Ali';
export const COUNTRY = 'Pakistan';
/** Set this when the contact address exists; every page shows it. */
export const CONTACT_EMAIL: string | null = 'wrufi.work@gmail.com';
export const UPDATED = '12 October 2026';
export const MIN_AGE = 13;

export const contactLine = () => (CONTACT_EMAIL
  ? `Email ${CONTACT_EMAIL}.`
  : 'A contact email address for privacy questions and requests is being set up and will appear here. Until then, everything you can ask for is available in the app: see your data (Account, Export everything), correct it (edit it), or delete it (Account, Delete my account).');

export type Section = { h: string; p: string[] };

export const PRIVACY: Section[] = [
  { h: 'Who we are', p: [
    `zeroed is a free app for splitting shared costs, made and run by ${OWNER}, an individual developer in ${COUNTRY} ("we"). We decide how the data described here is used.`,
  ] },
  { h: 'What we collect, and why', p: [
    'Your account: your name, and your email address and password if you sign up with them. Guest accounts have no email or password. If you continue with Google, Google tells us your name and email address (and your Google profile picture link, which we do not use); we never see your Google password. Passwords are handled by our sign-in provider and stored only in hashed form; we never see them. Sign-up emails, such as the link to confirm your address or reset your password, are sent through Gmail.',
    'What you add: groups, expenses (description, amount, currency, date, category, notes, how it is split), payments you record, and comments. People you add to a group are stored with the name you give them and, only if you type them in, their email address or phone number.',
    'Optional payment details you choose to show friends: a PayPal.me name, Venmo username, UPI ID, or other text such as a bank or Raast ID. Money never goes through zeroed.',
    'If you choose them: a username, so friends can find you by it, and a profile photo. You pick the photo with your phone\'s own photo picker, so zeroed receives only that one photo, never your photo library. It is stored with our storage provider at a long, random address, and anyone who has that address can open it.',
    'If you add one: a receipt photo on an expense, picked with your phone\'s own photo picker and made smaller before upload. Receipts are kept private: only the people in that expense can open them, through a link that stops working after an hour.',
    'Friend requests you send or receive, and whether they were accepted. People you block, and reports you send about someone (kept so we can review them).',
    'If you turn on notifications: your phone\'s notification address (a token from the push service), so we can tell you about expenses and payments with you (including edits, deletions and comments on them), being added to a group, friend requests and payment reminders. Nothing else is sent. Logging out removes it.',
    'Settings: your main currency, light or dark appearance, and when you last read your activity feed.',
    'Technical data: our hosting providers keep standard request logs (such as IP address, time and browser or device type) to run and protect the service.',
    'We use all of this only to run zeroed for you and the people you share groups with. We do not show ads, do not sell or rent data, and do not use it for profiling.',
  ] },
  { h: 'What we do not collect', p: [
    'No location, no contacts list, no camera or microphone, no access to your photo library beyond a photo you pick yourself, no advertising ID, and no analytics or tracking tools. The Android app asks only for internet access, and for permission to show notifications if you turn them on.',
  ] },
  { h: 'Who can see your data', p: [
    'Members of a group see that group, its members, expenses, payments and comments, and the payment details you chose to show. Nobody outside a group can see it. Anyone with a group\'s invite link can join that group, so share links only with people you trust.',
    'Someone who types your exact email or username can see your name, username and photo, and send you a friend request. Nobody can browse a list of users. Your email, phone number and payment details are visible only to your friends and the people in your groups.',
  ] },
  { h: 'Services that process data for us', p: [
    'Supabase: database, sign-in and profile photo storage. Data is stored on servers in Mumbai, India.',
    'Vercel: hosts the website and the Android app download.',
    'Google: "Continue with Google" sign-in, if you use it, and Gmail, which sends our account emails (confirming your address, resetting your password).',
    'Expo and Google Firebase Cloud Messaging: deliver notifications to your phone if you turn them on. They receive your notification address and the text of each notification (for example, a friend\'s first name, an expense description and an amount).',
    'ExchangeRate-API (open.er-api.com): when you convert a currency, the app may fetch public exchange rates from it, which shares your IP address with it. No personal data is sent.',
    'If you tap a payment link, PayPal, Venmo or your UPI app opens, and their own privacy policies apply to anything you do there.',
    'A Splitwise file you import is read on your device; only the expenses in it are saved to your account.',
  ] },
  { h: 'Storage on your device and cookies', p: [
    'zeroed stores your sign-in session and a copy of your data on your device (in the browser\'s local storage on the web, in the app\'s private storage on Android) so it opens fast and works offline. This is strictly necessary for the service you asked for. We set no advertising or analytics cookies and use no third-party trackers, so there is nothing to opt in to.',
  ] },
  { h: 'How long we keep it', p: [
    'We keep your data while your account exists. When you delete your account, your login is deleted and your name, email, phone, username, photo and payment details are removed at once, and open friend requests are cancelled. Expenses you shared with others stay in their groups under the name "Deleted user", because their balances depend on them. Copies may remain in our providers\' backups for a short time until those expire.',
  ] },
  { h: 'Your rights', p: [
    'You can see and download all your data (Account, Export everything), correct it (edit any item), and delete your account and personal data (Account, Delete my account). You can also object to or ask about how we use it. Depending on where you live, you may complain to your data protection authority.',
    'We rely on providing the service you asked for (contract) to process your account and expenses, and on our legitimate interest in keeping shared balances correct for other group members when someone leaves.',
  ] },
  { h: 'Children', p: [
    `zeroed is not meant for children under ${MIN_AGE}, and they must not use it. If we learn that a child under ${MIN_AGE} has an account, we delete it.`,
  ] },
  { h: 'Security', p: [
    'Data travels over encrypted connections (HTTPS), and the database only lets each person read what their groups allow. No system is perfectly secure, so please use a strong password.',
  ] },
  { h: 'Changes', p: [
    'If we change this policy, we update the date above, and for important changes we tell you in the app before they apply.',
  ] },
];

export const TERMS: Section[] = [
  { h: 'Agreement', p: [
    `These terms are an agreement between you and ${OWNER}, who runs zeroed. By creating an account or continuing as a guest, you agree to them and to the Privacy Policy. If you do not agree, do not use zeroed.`,
  ] },
  { h: 'Who can use zeroed', p: [
    `You must be at least ${MIN_AGE} years old. If the law where you live sets a higher age for agreeing to terms like these, you need a parent's or guardian's permission until you reach it.`,
  ] },
  { h: 'What zeroed does', p: [
    'zeroed helps you record shared costs and see who owes whom. It does not hold, send or receive money, and it is not a bank or payment service. Balances are worked out from what members enter; check them, and settle up with friends yourselves.',
  ] },
  { h: 'Your account', p: [
    'Keep your password private. You are responsible for what happens under your account. A guest account has no email or password: if you log out of it, lose your phone or clear the app\'s data before adding an email, you cannot get it back.',
  ] },
  { h: 'Your content', p: [
    'What you enter stays yours. You let us store it and show it to the members of the groups you put it in, only to run zeroed. Only add other people\'s details if you have a good reason and they would expect it.',
  ] },
  { h: 'Fair use', p: [
    'Do not use zeroed to break the law, harass anyone, enter other people\'s data without a legitimate reason, try to access data that is not yours, overload or attack the service, or copy it to build a competing service.',
  ] },
  { h: 'Price, payments and refunds', p: [
    'zeroed is free. We charge no fees, there are no in-app purchases and no hidden costs, so there is nothing to refund. If you pay a friend through a payment app opened from zeroed, that payment is between you, your friend and that app; zeroed is not part of it and cannot reverse it. If we ever offer something paid, it will be optional, clearly priced before you buy, and come with its own refund terms.',
  ] },
  { h: 'Other services', p: [
    'zeroed links to services we do not run, such as payment apps. Their own terms apply when you use them.',
  ] },
  { h: 'Changes and availability', p: [
    'zeroed is offered as it is, and we may change, pause or end it. We try to keep it running and correct but cannot promise it will always be available or error free. Before ending the service, we will give reasonable notice so you can export your data.',
  ] },
  { h: 'Ending your use', p: [
    'You can stop at any time and delete your account in the app. We may suspend accounts that break these terms.',
  ] },
  { h: 'Liability', p: [
    'As far as the law allows, we are not liable for indirect losses, or for money owed or paid between users. Nothing in these terms limits rights you have under consumer law that cannot be limited.',
  ] },
  { h: 'Law', p: [
    `These terms are governed by the laws of ${COUNTRY}, without taking away protections you have under the laws of the country where you live.`,
  ] },
  { h: 'Changes to these terms', p: [
    'If we change these terms, we update the date above, and for important changes we tell you in the app before they apply.',
  ] },
];

export const DELETION: Section[] = [
  { h: 'Delete your account in the app', p: [
    '1. Open zeroed (the app or zeroed-gamma.vercel.app) and log in.',
    '2. Go to Account, then Delete my account, and confirm.',
    'This deletes your login at once and removes your name, email, phone number, username, photo and payment details.',
  ] },
  { h: 'What stays', p: [
    'Expenses and payments you shared with others stay in their groups under "Deleted user", so their balances still add up. Nothing in them identifies you. Copies may remain in our providers\' backups for a short time until those expire.',
  ] },
  { h: 'Before you delete', p: [
    'Download your data first if you want it: Account, Export everything.',
  ] },
  { h: 'If you cannot log in', p: [] },
];
