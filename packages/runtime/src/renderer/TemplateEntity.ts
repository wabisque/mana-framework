import type { TemplateArtefact } from "@mana-js/parser";
import type { RenderScope } from "#renderer";
import ArtefactEntity from "#renderer/ArtefactEntity";
import Renderer from "#renderer/Renderer";

// `<Template>`: a group of nodes with no element of its own, so `<Template m-if="…">` shows or hides
// several at once. Its entities go where it stands.
export default class TemplateEntity extends ArtefactEntity {
  constructor(node: TemplateArtefact, scope: RenderScope) {
    super();

    this.children = Renderer.exec(node.children, scope);
  }
}
