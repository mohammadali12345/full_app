const { withDangerousMod } = require('expo/config-plugins');

/**
 * EAS/Android builds sometimes follow services.gradle.org → GitHub mirror and get HTTP 502.
 * Pin Gradle to 8.14.3 (RN 0.81 / Expo template), extend timeout, and skip
 * extra URL validation that can hit flaky mirrors.
 */
function withAndroidGradleWrapper(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const fs = require('fs/promises');
      const path = require('path');
      const wrapperPath = path.join(
        config.modRequest.platformProjectRoot,
        'gradle/wrapper/gradle-wrapper.properties'
      );
      let text;
      try {
        text = await fs.readFile(wrapperPath, 'utf8');
      } catch (e) {
        if (e && e.code === 'ENOENT') return config;
        throw e;
      }

      text = text.replace(
        /^distributionUrl=.*$/m,
        'distributionUrl=https\\://services.gradle.org/distributions/gradle-8.14.3-bin.zip'
      );
      text = text.replace(/^networkTimeout=\d+$/m, 'networkTimeout=120000');
      if (!/^networkTimeout=/m.test(text)) {
        text = text.replace(/(distributionUrl=.*\n)/, '$1networkTimeout=120000\n');
      }
      text = text.replace(/^validateDistributionUrl=.*$/m, 'validateDistributionUrl=false');
      if (!/^validateDistributionUrl=/m.test(text)) {
        text = text.replace(/(networkTimeout=.*\n)/, '$1validateDistributionUrl=false\n');
      }

      await fs.writeFile(wrapperPath, text, 'utf8');
      return config;
    },
  ]);
}

module.exports = (config) => withAndroidGradleWrapper(config);
