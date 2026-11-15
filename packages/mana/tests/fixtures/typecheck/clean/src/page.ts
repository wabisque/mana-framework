import Card from "./Card.mana";
import Logo from "./Logo.mana";
import Plain from "./Plain.mana";

export const page = {
  components: { Card, Logo, Plain },
  template: `<Logo /><Card title="Hi" :count="1" /><Plain />`,
};

export const title: string = Card.props?.title.default ?? "";
