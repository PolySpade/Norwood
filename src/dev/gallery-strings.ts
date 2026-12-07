/**
 * Sample copy for the development-only Style gallery. Not shipped UI, so it is
 * not in `src/i18n/en.json`. Keep every string generic: no health claims,
 * amounts, statistics or product names.
 */
export const galleryStrings = {
  title: 'Style gallery',
  subtitle: 'Development builds only. Every string here is sample text.',
  back: 'Back',
  openGallery: 'Open style gallery',

  scheme: {
    heading: 'Colour scheme',
    system: 'System',
    dark: 'Dark',
    light: 'Light',
    listLabel: 'Colour scheme preview',
  },

  sections: {
    colours: 'Colours',
    type: 'Type scale',
    radii: 'Radii',
    spacing: 'Spacing',
    sectionCard: 'SectionCard',
    pillButton: 'PillButton',
    chips: 'Chip and SegmentedTabs',
    toolbar: 'ToolbarRow',
    listRow: 'ListRow',
    navRow: 'NavRow',
    statTriplet: 'StatTriplet',
    statNumber: 'StatNumber',
    progress: 'ProgressBar and ProgressRing',
    mediaCard: 'MediaCard',
    heroHeader: 'HeroHeader',
    badge: 'Badge',
    gradeBadge: 'GradeBadge',
    cautionCard: 'CautionCard',
    successPanel: 'SuccessPanel',
    countdown: 'CountdownOverlay',
    tabBar: 'BottomTabBar',
    addSheet: 'AddSheet',
  },

  typeSample: 'Sample text',
  displaySample: '42',

  card: {
    title: 'Card title',
    action: 'See all',
    body: 'Body text inside a section card. It wraps onto as many lines as it needs.',
    plain: 'A card without a header row.',
  },

  buttons: {
    primary: 'Primary',
    secondary: 'Secondary',
    inverse: 'Inverse',
    withIcon: 'With icon',
    disabled: 'Disabled',
    busy: 'Busy',
    previous: 'Previous',
    next: 'Next',
  },

  chips: {
    one: 'Option one',
    two: 'Option two',
    tabsLabel: 'Sample tabs',
    tabs: ['All', 'First', 'Second', 'Third', 'Fourth'],
  },

  toolbar: { filters: 'Filters', sorting: 'Sorting', search: 'Search' },

  rows: {
    title: 'Row title',
    caption: 'Row caption',
    selected: 'Selected row',
    trailing: 'Row with trailing text',
    trailingValue: '08:00',
    static: 'Row without an action',
    navOne: 'Navigation row one',
    navTwo: 'Navigation row two',
  },

  triplet: [
    { label: 'Label one', value: 'Value' },
    { label: 'Label two', value: 'Value' },
    { label: 'Label three', value: 'Value' },
  ],

  stat: { value: '12', unit: '/ 20 min', caption: 'Stat caption', label: '12 of 20 minutes' },

  progress: {
    barLabel: 'Sample progress',
    ringOuter: 'Sample outer ring',
    ringMiddle: 'Sample middle ring',
    ringInner: 'Sample inner ring',
    less: 'Less',
    more: 'More',
    reset: 'Reset',
  },

  media: {
    titles: ['Media title one', 'Media title two', 'Media title three', 'Media title four'],
    meta: ['10 min', 'Level'],
    action: 'Sample action',
  },

  hero: { title: 'Hero title', badges: ['Badge one', 'Badge two'] },

  badges: { accent: '12', neutral: 'Neutral', onImage: 'On image' },

  caution: {
    title: 'Caution title',
    body: 'Plain sentences in the caution style. This is sample text, not guidance.',
    action: 'Sample action',
  },

  success: {
    title: 'Session logged',
    body: 'Two lines of sample body text sit here under the headline.',
    action: 'Done',
  },

  countdown: {
    steps: ['Step name one', 'Step name two', 'Step name three'],
    seeAll: 'See all steps',
    progressLabel: 'Sample routine progress',
    secondsLeft: (seconds: number) => `${seconds} seconds left`,
    start: 'Start timer',
    pause: 'Pause timer',
  },

  tabBar: {
    listLabel: 'Sample tab bar',
    add: 'Add',
    tabs: ['Tab one', 'Tab two', 'Tab three', 'Tab four'],
  },

  addSheet: { open: 'Open add sheet' },
} as const;
