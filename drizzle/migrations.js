// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_fearless_lethal_legion.sql';
import m0001 from './0001_young_gressill.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001
    }
  }
  