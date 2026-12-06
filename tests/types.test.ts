import __Protect__, {
  __Protect__ as namedProtect,
  VERSION,
  type ProtectInterfaceSchema,
  type ProtectableClassInstance,
} from '../types/index.js';

class AccountModel {
  constructor(public id: string) {}
}

const schema: ProtectInterfaceSchema = {
  greet: {
    name: 'string',
    count: 'number?',
    tag: ['string', 'null'],
    account: AccountModel,
    __before: (params) => ({ ...params }),
    __after: (result: string) => result.trim(),
    __return: 'string',
  },
  fetchAsync: {
    id: 'string|number',
    __return: 'Promise<string>',
  },
  balance: 'number',
};

const ProtectedService = __Protect__(
  true,
  class Service implements ProtectableClassInstance {
    __Debug__ = false;
    __Interface__ = schema;
    public title: string;

    constructor(title: string) {
      this.title = title;
    }

    greet({ name }: { name: string }): string {
      return `${this.title}: ${name}`;
    }

    async fetchAsync({ id }: { id: string | number }): Promise<string> {
      return String(id);
    }
  }
);

const svc = new ProtectedService('Demo');
const msg: string = svc.greet({ name: 'World' });
const ver: string = VERSION;
const sameFn = namedProtect === globalThis.__Protect__;

void msg;
void ver;
void sameFn;
