const path = require("path");

// 强制全仓库使用根目录同一份 React，避免 packages/ui/node_modules/react 与 desktop 各一份导致 hooks 异常
const reactDir = path.dirname(
    require.resolve("react/package.json", { paths: [__dirname] })
);
const reactDomDir = path.dirname(
    require.resolve("react-dom/package.json", { paths: [__dirname] })
);

module.exports = {
    preset: "ts-jest",
    testEnvironment: "jsdom",
    testMatch: [
        "<rootDir>/src/**/**/__tests__/**/*.test.(ts|tsx)",
    ],
    moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json", "node"],
    transform: {
        "^.+\\.(ts|tsx)$": [
            "ts-jest",
            {
                tsconfig: "tsconfig.json",
            },
        ],
    },
    moduleNameMapper: {
        "\\.(css|less|scss|sass)$": "identity-obj-proxy",
        "^react$": path.join(reactDir, "index.js"),
        "^react-dom$": path.join(reactDomDir, "index.js"),
        "^@goofy/file-ops$": path.join(
            __dirname,
            "../../packages/file-ops/src/index.ts"
        ),
        "^@goofy/file-ops/(.*)$": path.join(
            __dirname,
            "../../packages/file-ops/src/$1"
        ),
        // 单元测试直接引用 ui 源码子路径，避免通过 barrel 加载整包（React 双实例 / SplitterLayout）
        "^@goofy/ui/src/(.*)$": path.join(
            __dirname,
            "../../packages/ui/src/$1"
        ),
    },
};
