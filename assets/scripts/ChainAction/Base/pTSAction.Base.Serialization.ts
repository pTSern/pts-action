import { js } from "cc";
import type { CC_IEnumList } from "db://pts-core/scripts/interfaces/cc/CC.IEnumable";

type _TAbstractCtor<T extends pTSAction_Base_Serialization = pTSAction_Base_Serialization> =
    abstract new (...args: any[]) => T;
type _TCtor<T extends pTSAction_Base_Serialization = pTSAction_Base_Serialization> =
    new (...args: any[]) => T;

interface _IRegistryEntry<T extends pTSAction_Base_Serialization> {
    ctor: _TCtor<T>;
    name?: string;
    instance?: T;
}

const _$registries = new WeakMap<Function, Map<string, _IRegistryEntry<any>>>();
const _$pending = new WeakMap<Function, _IRegistryEntry<any>[]>();

function _$get_map<T extends pTSAction_Base_Serialization>(
    owner: _TAbstractCtor<T>
): Map<string, _IRegistryEntry<T>> {
    let _map = _$registries.get(owner) as Map<string, _IRegistryEntry<T>> | undefined;
    if (!_map) {
        _map = new Map<string, _IRegistryEntry<T>>();
        _$registries.set(owner, _map);
    }

    const _queue = _$pending.get(owner);
    if (_queue && _queue.length > 0) {
        for (const _entry of _queue) {
            const _name = _entry.name || js.getClassName(_entry.ctor);
            if (_name) {
                _map.set(_name, _entry);
            }
        }
        _queue.length = 0;
    }

    return _map;
}

export abstract class pTSAction_Base_Serialization {
    static get<T extends pTSAction_Base_Serialization>(
        this: _TAbstractCtor<T>,
        name: string
    ): T | null {
        const _entry = _$get_map(this).get(name);
        if (!_entry) return null;
        if (!_entry.instance) {
            _entry.instance = new _entry.ctor();
        }
        return _entry.instance;
    }

    static register<T extends pTSAction_Base_Serialization>(
        this: _TAbstractCtor<T>,
        name?: string
    ): <TTarget extends _TCtor<T>>(target: TTarget) => void {
        return (target) => {
            let _queue = _$pending.get(this);
            if (!_queue) {
                _queue = [];
                _$pending.set(this, _queue);
            }
            _queue.push({ ctor: target, name });
        };
    }

    static list<T extends pTSAction_Base_Serialization>(
        this: _TAbstractCtor<T>
    ): T[] {
        const _arr: T[] = [];
        for (const _entry of _$get_map(this).values()) {
            if (!_entry.instance) {
                _entry.instance = new _entry.ctor();
            }
            _arr.push(_entry.instance);
        }
        return _arr;
    }

    static enums<T extends pTSAction_Base_Serialization>(
        this: _TAbstractCtor<T>
    ): CC_IEnumList<string, string>[] {
        const _arr: CC_IEnumList<string, string>[] = [];
        for (const _name of _$get_map(this).keys()) {
            _arr.push({ name: _name, value: _name });
        }
        return _arr;
    }
}
