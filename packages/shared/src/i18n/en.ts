// English is the reference locale: its key structure types every other
// locale (see ../i18next.d.ts) and is the fallback for missing keys.
const en: Translations = {
  common: {
    appName: 'Saecula',
    cancel: 'Cancel',
    close: 'Close',
    delete: 'Delete',
  },
  tabs: {
    home: 'Home',
    calendar: 'Calendar',
    saints: 'Saints',
    bible: 'Bible',
    catechism: 'Catechism',
    explore: 'Explore',
    profile: 'Profile',
  },
  catechism: {
    title: 'Catechism',
    loadError: 'Could not load the Catechism',
    translation: 'Translation',
  },
  calendar: {
    title: 'Calendar',
    readings: 'Daily readings',
    readingsDesc: "The day's Mass readings",
    saints: 'Saints',
    saintsDesc: 'Feasts and memorials',
    celebrations: 'Celebrations',
    celebrationsDesc: 'The liturgical year',
    today: 'Today',
    loadError: 'Could not load the readings',
    noReadings: 'No readings available for this day.',
    calendarLoadError: 'Could not load the calendar',
    seasons: 'Seasons',
    solemnitiesAndFeasts: 'Solemnities & feasts',
    optional: 'optional',
    holyDay: 'Holy day of obligation',
    saintsEmpty: 'Only ferial days this month.',
    celebrationsEmpty: 'No solemnities or feasts this month.',
    alternative: 'or',
    readingTypes: {
      reading_1: 'First reading',
      reading_i: 'First reading',
      reading_2: 'Second reading',
      reading_ii: 'Second reading',
      responsorial_psalm: 'Responsorial psalm',
      psalm: 'Psalm',
      sequence: 'Sequence',
      gospel: 'Gospel',
      epistle: 'Epistle',
      reading_iii: 'Third reading',
      reading_iv: 'Fourth reading',
      reading_v: 'Fifth reading',
      reading_vi: 'Sixth reading',
      reading_vii: 'Seventh reading',
    },
  },
  home: {
    title: 'Today',
    dailyVerse: 'Daily verse',
    dailyCatechism: 'Catechism of the day',
    picture: 'Picture of the day',
    prayers: 'Prayers',
    ask: 'Ask',
    bible: 'Bible',
    celebrationOfDay: 'Celebration of the day',
  },
  streak: {
    title: 'Streak',
    tagline: 'Every day you pray or read feeds the flame.',
    current: 'current streak',
    best: 'best streak',
    today: 'Done today',
    notToday: 'Not yet today',
    daysThisYear_one: '{{count}} day this year',
    daysThisYear_other: '{{count}} days this year',
    weeks_one: '{{count}} week in a row',
    weeks_other: '{{count}} weeks in a row',
    history: 'View history',
    completedTitle: 'Day complete!',
    keepGoing: 'Keep it up. Don’t let it go out.',
    continue: 'Continue',
  },
  prayers: {
    individual: 'Prayers',
    guided: 'Guided prayers',
    language: 'Language',
    todaysMysteries: "Today's mysteries",
    mysteries: 'Mysteries',
    order: 'Order of prayer',
    forEachMystery: 'For each of the five mysteries',
    begin: 'Begin',
    finished: 'Prayer complete',
    again: 'Pray again',
    done: 'Done',
  },
  reader: {
    search: 'Search',
    accessibility: 'Accessibility',
    fontSize: 'Font size',
    searchPlaceholder: 'Search…',
    searchHint: 'Type at least two letters to search.',
    noResults: 'No results',
  },
  bible: {
    title: 'Bible',
    bookAndVersion: 'Book & version',
    chapter: 'chapter',
    version: 'Version',
    oldTestament: 'Old Testament',
    newTestament: 'New Testament',
    chaptersAbbr: 'ch.',
    loadError: 'Could not load the chapter',
    publicDomain: 'Public domain',
    textFrom: 'Text taken from {{site}}',
  },
  explore: {
    title: 'Explore',
  },
  saints: {
    title: 'Saints',
    exploreCardBody: 'Fathers and Doctors of the Church',
    roleFather: 'Church Father',
    roleSaint: 'Saint',
    works: 'Works',
    loadError: 'Could not load the saints',
    noDetail: 'No details for this saint yet.',
    searchPlaceholder: 'Search saints',
    monthAll: 'All',
    noResults: 'No saints match your filters.',
  },
  profile: {
    title: 'Profile',
    account: 'Account',
    signOut: 'Sign out',
    help: 'Help',
    rate: 'Rate the app',
    privacy: 'Privacy policy',
  },
  feedback: {
    title: 'Send feedback',
    intro: 'Tell us what does not work or what you miss. We read every message.',
    message: 'Your message',
    send: 'Send',
    sent: 'Thank you. We got your message.',
    error: 'It could not be sent. Check your connection and try again.',
  },
  deleteAccount: {
    title: 'Delete account',
    intro: 'This deletes your account and everything in it: saved verses and notes, your streak, your questions to the assistant and your API keys. It happens at once and cannot be undone.',
    password: 'Type your password to confirm',
    confirm: 'Delete my account',
    withGoogle: 'Confirm with Google and delete',
    wrongPassword: 'That is not the password of this account.',
    wrongGoogle: 'Choose the Google account you sign in with.',
    error: 'It could not be done. Check your connection and try again.',
  },
  apiKeys: {
    title: 'API keys',
    advanced: 'For advanced users',
    subtitle: 'For advanced users: let an AI assistant of your own read your Saecula library over MCP. The app does not need a key.',
    newKey: 'New key',
    namePlaceholder: 'Name (e.g. laptop)',
    create: 'Create',
    copyOnce: 'Copy it now — this key is never shown again.',
    copy: 'Copy',
    copied: 'Copied',
    done: 'Done',
    revokeConfirm: 'Anything using this key stops working immediately.',
    revoke: 'Revoke',
    empty: 'No keys yet.',
    calls: 'calls',
    errors: 'errors',
    loadError: 'Could not load your keys',
    createError: 'Could not create the key',
    tooMany: 'Too many active keys. Revoke one first.',
    revokeError: 'Could not revoke the key',
  },
  notifications: {
    streakTitle: 'Don\'t break your streak!',
    streakBody: 'You have not checked in today yet.',
    verseTitle: 'Today\'s verse',
    verseBody: 'Open the app to read today\'s verse.',
    prayerTitle: 'Time to pray',
    prayerBody: 'Take a moment for prayer.',
  },
  settings: {
    title: 'Settings',
    theme: 'Theme',
    dark: 'Dark',
    amoled: 'AMOLED',
    light: 'Light',
    accent: 'Accent color',
    language: 'Language',
    translation: 'Bible translation',
    defaultTranslation: 'Default (per language)',
    notifications: 'Notifications',
    streakReminder: 'Streak reminder',
    dailyVerse: "Today's verse",
    prayerPrompt: 'Prayer prompt',
    notificationsDenied: 'Notifications are off in system settings.',
  },
  onboarding: {
    helloTitle: 'Hi, I’m Ignis',
    helloText: 'I’m the phoenix of Saecula, and my name means “fire”. I’ll be with you as you read, pray and get to know the faith, day by day.',
    doTitle: 'Read, pray and ask',
    doRead: 'Read the Bible and the Catechism',
    doPray: 'Pray with guided prayers',
    doAsk: 'Ask your questions about the faith',
    doFollow: 'Follow the liturgical calendar',
    whyTitle: 'Why a phoenix?',
    whyText:
      'Legend says I die in the fire and rise from my ashes. That is why the first Christians saw in me a sign of the Resurrection.',
    riseTitle: 'Die and rise with Christ',
    riseText: 'Every day we die to ourselves and to sin, and Christ raises us to new life with him.',
    riseVerse: '“If we died with Christ, we believe that we will also live with him.”',
    riseReference: 'Romans 6:8',
    streakTitle: 'Your streak is that fire',
    streakText: 'Each day you pray or read, you light a flame. If it goes out, you can always rise again.',
    skip: 'Skip',
    next: 'Next',
    haveAccount: 'I already have an account',
  },
  login: {
    email: 'Email',
    password: 'Password',
    signIn: 'Sign in',
    createAccount: 'Create account',
    haveAccount: 'Already have an account? Sign in',
    noAccount: "Don't have an account? Register",
    connectionFailed: 'Connection failed',
    wrongCredentials: 'Wrong email or password.',
    emailTaken: 'There is already an account with this email.',
    tooMany: 'Too many attempts. Wait a minute and try again.',
    checkFields: 'Check the email and use a password of at least 8 characters.',
    forgotPassword: 'Forgot password?',
    verifyTitle: 'Verify your email',
    verifySubtitle: 'Enter the 6-digit code we just emailed you.',
    codePlaceholder: 'Verification code',
    confirmCode: 'Confirm',
    resendCode: 'Resend code',
    invalidCode: 'Invalid or expired code',
    emailNotVerified: 'Please verify your email to continue',
    forgotTitle: 'Reset your password',
    forgotSubtitle: 'Enter your email and we will send you a code.',
    sendResetCode: 'Send code',
    resetSubtitle: 'Enter the code and your new password.',
    newPassword: 'New password',
    resetPassword: 'Reset password',
    backToLogin: 'Back to sign in',
    google: 'Continue with Google',
    googleFailed: 'Google did not answer. Try again.',
    googleConflict: 'There is already an account with this email. Sign in with its password.',
    emailExample: 'name@example.com',
    yourPassword: 'Your password',
    createPassword: 'Create a password',
  },
  chat: {
    title: 'Ask',
    placeholder: 'Ask about Scripture or the Catechism…',
    empty: 'Ask a question to begin.',
    newChat: 'New chat',
    history: 'History',
    emptyHistory: 'No conversations yet.',
    thinking: 'Thinking…',
    consulting: 'Consulting {{source}}…',
    error: 'Something went wrong. Please try again.',
    dailyLimit: 'You have asked today’s {{limit}} questions. You can ask again tomorrow.',
    retry: 'Retry',
    disabled: 'The assistant is not available yet.',
    deleteConfirm: 'Delete this conversation?',
    toolDone: 'Done',
    toolWorking: 'Working…',
    toolInput: 'Input',
    toolOutput: 'Output',
    copy: 'Copy',
    copied: 'Copied',
    report: 'Report answer',
    reportIntro: 'We will get this answer together with your question, and review it.',
    reportReason: 'What is wrong? (optional)',
    reported: 'Thank you. We will review this answer.',
    details: 'Details',
    references: 'References',
    model: 'Model',
    tools: 'Tools',
    noTools: 'No tools were used for this answer.',
    toolSearchScripture: 'Consulting the Scriptures…',
    toolGetVerses: 'Reading a passage of Scripture…',
    toolSearchCatechism: 'Searching the Catechism…',
    toolGetCatechism: 'Reading the Catechism…',
    toolGraphRelated: 'Looking up related references…',
    toolSearchScripturePast: 'Consulted the Scriptures',
    toolGetVersesPast: 'Read a passage of Scripture',
    toolSearchCatechismPast: 'Searched the Catechism',
    toolGetCatechismPast: 'Read the Catechism',
    toolGraphRelatedPast: 'Looked up related references',
    suggestions: 'Suggested questions',
    suggestWhatDoesChurchTeach: 'What does the Church teach about grace?',
    suggestCatechismOnFaith: "What does the Catechism say about faith?",
    suggestDailyGospel: 'How can I live out today’s Gospel?',
    suggestExplainBaptism: 'Explain the meaning of Baptism.',
  },
  bookmarks: {
    title: 'Saved',
    all: 'All',
    highlighted: 'Highlighted',
    withNotes: 'With notes',
    empty: 'No saved verses yet. Tap and hold any verse in the Bible to save it.',
    save: 'Save verse',
    saved: 'Saved',
    remove: 'Remove from saved',
    highlight: 'Highlight',
    addNote: 'Add a note',
    editNote: 'Edit note',
    notePlaceholder: 'Write your personal note…',
    saveNote: 'Save note',
    share: 'Share',
    shareImage: 'Share as image',
    background: 'Background',
    bgNone: 'No background',
    bgImage: 'Image',
    shareText: 'Share as text',
    copyLink: 'Copy link',
    shareVia: 'Shared via Saecula',
    saveError: 'Could not save the verse',
    removeError: 'Could not remove the verse',
    highlightError: 'Could not apply highlight',
    noteError: 'Could not save the note',
    multiSelect: '{{count}} selected',
    multiSelectOne: '1 selected',
    highlightSelected: 'Highlight selected',
    noteForSelected: 'Add note to selected',
    noteForSelectedPlaceholder: 'Write a note for the selected verses…',
    shareMulti: 'Share as text',
    shareMultiImage: 'Share as image',
    shareMultiImageHint: 'Max 3 verses for image share',
    imageSaved: 'Image saved to gallery',
    imageSaveError: 'Could not save image',
    note: 'Note',
    related: 'Related',
    relatedEmpty: 'Nothing related yet.',
    seeRelated: 'See related',
    format: 'Format',
  },
};

// Shared shape: same keys everywhere, free values per locale.
export interface Translations {
  common: { appName: string; cancel: string; close: string; delete: string };
  tabs: {
    home: string;
    calendar: string;
    saints: string;
    bible: string;
    catechism: string;
    explore: string;
    profile: string;
  };
  catechism: {
    title: string;
    loadError: string;
    translation: string;
  };
  calendar: {
    title: string;
    readings: string;
    readingsDesc: string;
    saints: string;
    saintsDesc: string;
    celebrations: string;
    celebrationsDesc: string;
    today: string;
    loadError: string;
    noReadings: string;
    calendarLoadError: string;
    seasons: string;
    solemnitiesAndFeasts: string;
    optional: string;
    holyDay: string;
    saintsEmpty: string;
    celebrationsEmpty: string;
    alternative: string;
    readingTypes: Record<string, string>;
  };
  home: {
    title: string;
    dailyVerse: string;
    dailyCatechism: string;
    picture: string;
    prayers: string;
    ask: string;
    bible: string;
    celebrationOfDay: string;
  };
  streak: {
    title: string;
    tagline: string;
    current: string;
    best: string;
    today: string;
    notToday: string;
    daysThisYear_one: string;
    daysThisYear_other: string;
    weeks_one: string;
    weeks_other: string;
    history: string;
    completedTitle: string;
    keepGoing: string;
    continue: string;
  };
  prayers: {
    individual: string;
    guided: string;
    language: string;
    todaysMysteries: string;
    mysteries: string;
    order: string;
    forEachMystery: string;
    begin: string;
    finished: string;
    again: string;
    done: string;
  };
  reader: {
    search: string;
    accessibility: string;
    fontSize: string;
    searchPlaceholder: string;
    searchHint: string;
    noResults: string;
  };
  bible: {
    title: string;
    bookAndVersion: string;
    chapter: string;
    version: string;
    oldTestament: string;
    newTestament: string;
    chaptersAbbr: string;
    loadError: string;
    publicDomain: string;
    textFrom: string;
  };
  explore: {
    title: string;
  };
  saints: {
    title: string;
    exploreCardBody: string;
    roleFather: string;
    roleSaint: string;
    works: string;
    loadError: string;
    noDetail: string;
    searchPlaceholder: string;
    monthAll: string;
    noResults: string;
  };
  profile: { title: string; account: string; signOut: string; help: string; rate: string; privacy: string };
  feedback: { title: string; intro: string; message: string; send: string; sent: string; error: string };
  deleteAccount: {
    title: string;
    intro: string;
    password: string;
    confirm: string;
    withGoogle: string;
    wrongPassword: string;
    wrongGoogle: string;
    error: string;
  };
  apiKeys: {
    title: string;
    advanced: string;
    subtitle: string;
    newKey: string;
    namePlaceholder: string;
    create: string;
    copyOnce: string;
    copy: string;
    copied: string;
    done: string;
    revokeConfirm: string;
    revoke: string;
    empty: string;
    calls: string;
    errors: string;
    loadError: string;
    createError: string;
    tooMany: string;
    revokeError: string;
  };
  notifications: {
    streakTitle: string;
    streakBody: string;
    verseTitle: string;
    verseBody: string;
    prayerTitle: string;
    prayerBody: string;
  };
  settings: {
    title: string;
    theme: string;
    dark: string;
    amoled: string;
    light: string;
    accent: string;
    language: string;
    translation: string;
    defaultTranslation: string;
    notifications: string;
    streakReminder: string;
    dailyVerse: string;
    prayerPrompt: string;
    notificationsDenied: string;
  };
  chat: {
    title: string;
    placeholder: string;
    empty: string;
    newChat: string;
    history: string;
    emptyHistory: string;
    thinking: string;
    consulting: string;
    error: string;
    dailyLimit: string;
    retry: string;
    disabled: string;
    deleteConfirm: string;
    toolDone: string;
    toolWorking: string;
    toolInput: string;
    toolOutput: string;
    copy: string;
    copied: string;
    report: string;
    reportIntro: string;
    reportReason: string;
    reported: string;
    details: string;
    references: string;
    model: string;
    tools: string;
    noTools: string;
    toolSearchScripture: string;
    toolGetVerses: string;
    toolSearchCatechism: string;
    toolGetCatechism: string;
    toolGraphRelated: string;
    toolSearchScripturePast: string;
    toolGetVersesPast: string;
    toolSearchCatechismPast: string;
    toolGetCatechismPast: string;
    toolGraphRelatedPast: string;
    suggestions: string;
    suggestWhatDoesChurchTeach: string;
    suggestCatechismOnFaith: string;
    suggestDailyGospel: string;
    suggestExplainBaptism: string;
  };
  onboarding: {
    helloTitle: string;
    helloText: string;
    doTitle: string;
    doRead: string;
    doPray: string;
    doAsk: string;
    doFollow: string;
    whyTitle: string;
    whyText: string;
    riseTitle: string;
    riseText: string;
    riseVerse: string;
    riseReference: string;
    streakTitle: string;
    streakText: string;
    skip: string;
    next: string;
    haveAccount: string;
  };
  login: {
    email: string;
    password: string;
    signIn: string;
    createAccount: string;
    haveAccount: string;
    noAccount: string;
    connectionFailed: string;
    wrongCredentials: string;
    emailTaken: string;
    tooMany: string;
    checkFields: string;
    forgotPassword: string;
    verifyTitle: string;
    verifySubtitle: string;
    codePlaceholder: string;
    confirmCode: string;
    resendCode: string;
    invalidCode: string;
    emailNotVerified: string;
    forgotTitle: string;
    forgotSubtitle: string;
    sendResetCode: string;
    resetSubtitle: string;
    newPassword: string;
    resetPassword: string;
    backToLogin: string;
    google: string;
    googleFailed: string;
    googleConflict: string;
    emailExample: string;
    yourPassword: string;
    createPassword: string;
  };
  bookmarks: {
    title: string;
    all: string;
    highlighted: string;
    withNotes: string;
    empty: string;
    save: string;
    saved: string;
    remove: string;
    highlight: string;
    addNote: string;
    editNote: string;
    notePlaceholder: string;
    saveNote: string;
    share: string;
    shareImage: string;
    background: string;
    bgNone: string;
    bgImage: string;
    shareText: string;
    copyLink: string;
    shareVia: string;
    saveError: string;
    removeError: string;
    highlightError: string;
    noteError: string;
    multiSelect: string;
    multiSelectOne: string;
    highlightSelected: string;
    noteForSelected: string;
    noteForSelectedPlaceholder: string;
    shareMulti: string;
    shareMultiImage: string;
    shareMultiImageHint: string;
    imageSaved: string;
    imageSaveError: string;
    note: string;
    related: string;
    relatedEmpty: string;
    seeRelated: string;
    format: string;
  };
}

export default en;
