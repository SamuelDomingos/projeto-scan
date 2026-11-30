import type { Config } from "jest"

const config: Config = {
  moduleFileExtensions: ["js", "json", "ts"],
  rootDir: "src",
  testRegex: ".*\\.spec\\.ts$",
  transform: {
    "^.+\\.(t|j)s$": ["ts-jest", { tsconfig: "tsconfig.json" }],
  },
  testEnvironment: "node",
  collectCoverageFrom: ["**/*.(t|j)s"],
  coverageDirectory: "../coverage",
}

export default config
