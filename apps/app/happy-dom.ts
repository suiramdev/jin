import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();

Object.assign(globalThis, { __DEV__: false, IS_REACT_ACT_ENVIRONMENT: true });
