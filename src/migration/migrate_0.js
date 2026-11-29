// v0 -> v1: the global allow/block mode becomes a mode per feature. A mode already there was chosen since: kept
export default function run(configuration) {
    if (!configuration) return {};
    const result = configuration;

    const isWhitelist = !result.originsFilterIsBlacklist;

    result.assignMeTaskWhitelistMode ??= isWhitelist;
    result.saveKnowledgeWhitelistMode ??= isWhitelist;
    result.awesomeLoadingLargeWhitelistMode ??= isWhitelist;
    result.awesomeLoadingSmallWhitelistMode ??= isWhitelist;
    result.awesomeStyleWhitelistMode ??= isWhitelist;
    result.starringTaskEffectWhitelistMode ??= isWhitelist;
    result.unfocusAppWhitelistMode ??= isWhitelist;
    result.themeSwitchWhitelistMode ??= isWhitelist;

    delete result.originsFilterIsBlacklist;

    return result;
}
