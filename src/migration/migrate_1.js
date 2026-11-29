// v1 -> v2: starringTaskEffect is renamed starringPriorityEffect. A new key already there was set since: kept
export default function run(configuration) {
    if (!configuration) return {};
    const result = configuration;

    result.starringPriorityEffectEnabled ??= result.starringTaskEffectEnabled;
    result.starringPriorityEffectWhitelistMode ??= result.starringTaskEffectWhitelistMode;
    delete result.starringTaskEffectEnabled;
    delete result.starringTaskEffectWhitelistMode;

    const origins = result.originsFilterOrigins || {};

    for (const origin in origins) {
        if (Object.keys(origins[origin]).includes('starringTaskEffect')) {
            origins[origin].starringPriorityEffect ??= origins[origin].starringTaskEffect;
            delete origins[origin].starringTaskEffect;
        }
    }

    return result;
}
