/// <reference types="jest" />
import rawDb from '../../data/evidence-database.json';

import {
  clearContentOverride,
  compareVersions,
  contentSchema,
  getBundledContentVersion,
  getContent,
  getContentOrigin,
  getContentVersion,
  refreshContentFrom,
  setContentOverride,
  subscribeContent,
  type ContentSource,
} from '@/content';

type Mutable = { meta: { version: string }; [key: string]: unknown };

function cloneDb(version?: string): Mutable {
  const copy = structuredClone(rawDb) as Mutable;
  if (version !== undefined) copy.meta.version = version;
  return copy;
}

afterEach(() => {
  clearContentOverride();
});

describe('bundled content', () => {
  it('validates against the schema', () => {
    const result = contentSchema.safeParse(rawDb);
    expect(result.success ? [] : result.error.issues).toEqual([]);
  });

  it('has all 21 top-level keys and keeps every key through validation', () => {
    expect(Object.keys(rawDb)).toHaveLength(21);
    // Loose objects: parsing must not strip anything, at any depth.
    expect(contentSchema.parse(rawDb)).toEqual(rawDb);
  });

  it('exposes typed content and the version from meta.version', () => {
    expect(getContentOrigin()).toBe('bundled');
    expect(getContentVersion()).toBe(rawDb.meta.version);
    expect(getContent().shampoo_guide.profiles.map((p) => p.id)).toContain('balanced');
    expect(getContent()).toBe(getContent());
  });
});

describe('compareVersions', () => {
  it('orders semver strings', () => {
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('1.0.1', '1.0.0')).toBe(1);
    expect(compareVersions('1.2.0', '1.10.0')).toBe(-1);
    expect(compareVersions('2.0.0', '1.99.99')).toBe(1);
    expect(compareVersions('1.0.0-rc.1', '1.0.0')).toBe(-1);
    expect(compareVersions('1.0.0-rc.2', '1.0.0-rc.10')).toBe(-1);
    expect(compareVersions('1.0.0+build5', '1.0.0')).toBe(0);
  });

  it('returns null for anything that is not semver', () => {
    expect(compareVersions('1.0', '1.0.0')).toBeNull();
    expect(compareVersions('latest', '1.0.0')).toBeNull();
  });
});

describe('setContentOverride', () => {
  it('accepts a newer valid document and notifies subscribers', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeContent(listener);
    // One major version above whatever the bundled database is at.
    const newer = `${Number(rawDb.meta.version.split('.')[0]) + 1}.0.0`;
    const result = setContentOverride(cloneDb(newer));
    unsubscribe();

    expect(result).toEqual({ accepted: true, version: newer });
    expect(getContentVersion()).toBe(newer);
    expect(getContentOrigin()).toBe('override');
    expect(getBundledContentVersion()).toBe(rawDb.meta.version);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('accepts the same version as bundled', () => {
    expect(setContentOverride(cloneDb()).accepted).toBe(true);
  });

  it('rejects an older version and keeps the bundled document', () => {
    const result = setContentOverride(cloneDb('0.9.9'));
    expect(result).toMatchObject({ accepted: false, reason: 'older_than_bundled' });
    expect(getContentOrigin()).toBe('bundled');
    expect(getContentVersion()).toBe(rawDb.meta.version);
  });

  it('rejects a pre-release of the bundled version', () => {
    const result = setContentOverride(cloneDb(`${rawDb.meta.version}-beta.1`));
    expect(result).toMatchObject({ accepted: false, reason: 'older_than_bundled' });
  });

  it('rejects a document with a non-semver version', () => {
    const result = setContentOverride(cloneDb('2'));
    expect(result).toMatchObject({ accepted: false, reason: 'invalid_document' });
    expect(getContentOrigin()).toBe('bundled');
  });

  it('rejects a document that fails the schema, even with a newer version', () => {
    const broken = cloneDb('9.0.0');
    delete broken.interventions;
    expect(setContentOverride(broken)).toMatchObject({ accepted: false, reason: 'invalid_document' });
    expect(setContentOverride(null)).toMatchObject({ accepted: false, reason: 'invalid_document' });
    expect(setContentOverride('not a document')).toMatchObject({ accepted: false });
    expect(getContentOrigin()).toBe('bundled');
  });

  it('a rejected document does not replace an accepted override', () => {
    setContentOverride(cloneDb('1.99.0'));
    setContentOverride(cloneDb('0.1.0'));
    expect(getContentVersion()).toBe('1.99.0');
  });
});

describe('refreshContentFrom', () => {
  it('applies what a ContentSource returns', async () => {
    const source: ContentSource = { name: 'test', fetchLatest: async () => cloneDb('1.99.0') };
    await expect(refreshContentFrom(source)).resolves.toEqual({ accepted: true, version: '1.99.0' });
    expect(getContentVersion()).toBe('1.99.0');
  });

  it('does nothing when the source has no document', async () => {
    const source: ContentSource = { name: 'test', fetchLatest: async () => null };
    await expect(refreshContentFrom(source)).resolves.toMatchObject({
      accepted: false,
      reason: 'nothing_to_apply',
    });
    expect(getContentOrigin()).toBe('bundled');
  });
});
