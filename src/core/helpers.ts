import { ComponentDefinition } from '#core';
import Application from '#core/Application';

const COMPONENT_NAME_VALIDITY_REGEXP = /^[a-z][a-z\d]*(?:-[a-z][a-z\d]*)*|[A-Z][A-Za-z\d]*$/;
const PARAMETER_NAME_CAMEL_REGEXP = /^[a-z$][A-Za-z\d$]*$/;
const PARAMETER_NAME_KEBAB_REGEXP = /^[a-z$][a-z\d$]*(?:-[a-z$][a-z\d$]*)*$/;

export function createApp(component: ComponentDefinition): Application {
  return new Application(component);
}

export function stringIsCamelParameterName(string: string): boolean {
  return PARAMETER_NAME_CAMEL_REGEXP.test(string);
}

export function stringIsKebabParameterName(string: string): boolean {
  return PARAMETER_NAME_KEBAB_REGEXP.test(string);
}

export function stringIsValidComponentName(string: string): boolean {
  return COMPONENT_NAME_VALIDITY_REGEXP.test(string);
}
