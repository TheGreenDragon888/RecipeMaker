/**
 * @jest-environment node
 */
// Checks the settings EAS Build reads (app.json and eas.json) for the TestFlight and Google Play beta builds.
// Runs in Node, like the Metro config test: these files are build tooling, not app code.
import fs from 'fs';
import path from 'path';
import { imageBaseUrlFrom } from '../../src/data/recipePhotos';

const projectRoot = path.resolve(__dirname, '../..');

function readJson(file: string) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, file), 'utf8'));
}

const expo = readJson('app.json').expo;

function easBuildProfiles(): Record<string, any> {
  return readJson('eas.json').build;
}

describe('app.json store identity', () => {
  // The stores tie an app to this id for good: once a build is uploaded it can never change.
  const APP_ID = 'com.thegreendragon888.recipemaker';

  it('gives the iOS app its bundle identifier', () => {
    expect(expo.ios.bundleIdentifier).toBe(APP_ID);
  });

  it('gives the Android app the same id as its package name', () => {
    expect(expo.android.package).toBe(APP_ID);
  });

  it('tells Apple the app uses no non-exempt encryption, so TestFlight builds need no export questions', () => {
    expect(expo.ios.infoPlist.ITSAppUsesNonExemptEncryption).toBe(false);
  });
});

describe('eas.json build profiles', () => {
  it('has a preview and a production profile', () => {
    expect(Object.keys(easBuildProfiles())).toEqual(expect.arrayContaining(['preview', 'production']));
  });

  // .env.local is git-ignored, so EAS never uploads it: each build profile must carry the photo host itself.
  it.each(['preview', 'production'])('gives the %s build the recipe photos host', (profile) => {
    const setting = easBuildProfiles()[profile].env?.EXPO_PUBLIC_RECIPE_IMAGE_BASE_URL;
    expect(imageBaseUrlFrom(setting)).toBe('https://thegreendragon888.github.io/recipemaker-photos');
  });

  it('builds the Android preview as an APK that testers can install without the Play Store', () => {
    expect(easBuildProfiles().preview.android.buildType).toBe('apk');
  });

  it('raises the build number on every production build, so the stores never reject a repeat', () => {
    expect(easBuildProfiles().production.autoIncrement).toBe(true);
  });
});
