export { default as Application } from "#/Application";

export * from "#parser";
export * from "#renderer";
export * from "#utilities";

export interface Component {
  template?: string;
}
