# @afterparty/registry

Lists all game modes. Exports `serverModes` (from `modes/*/server`) and `webModes` (lazy imports of `modes/*/host` and `modes/*/controller`) from separate entry points so server and web never import each other's code.
