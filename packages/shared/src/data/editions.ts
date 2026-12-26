// The editions of the Bible, by translation id. SOURCES.md says where each text
// comes from and its license.
export interface Edition {
  // Short, to pick it among the others.
  name: string;
  title: string;
  // Who holds the rights; missing when the text is in the public domain.
  rights?: string;
  site: string;
}

export const EDITIONS: Record<string, Edition | undefined> = {
  cee_2011: {
    name: 'Conferencia Episcopal Española',
    title: 'Sagrada Biblia, versión oficial de la Conferencia Episcopal Española',
    rights: 'Conferencia Episcopal Española, BAC',
    site: 'conferenciaepiscopal.es',
  },
  web_ce: {
    name: 'World English Bible',
    title: 'World English Bible, Catholic Edition',
    site: 'ebible.org',
  },
  nova_vulgata: {
    name: 'Nova Vulgata',
    title: 'Nova Vulgata, Bibliorum Sacrorum Editio',
    rights: 'Libreria Editrice Vaticana',
    site: 'vatican.va',
  },
};
