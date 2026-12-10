import { _decorator, CCInteger, Node } from "cc";
import { pTSAction_Condition_Base } from "../Base/pTSAction.Condition.Base";
import { pTSAction_Manager_Base } from "./pTSAction.Manager.Base";
import { editor_property } from "db://pts-core/scripts/utils/pClass";
import { pTSAction_Condition_Looper_Base } from "../Base/pTSAction.Condition.Looper.Base";
import { pClass, pConst, pGlobal } from "db://pts-core/scripts/utils";
import { pTSAction_Condition_Conditioner } from "../Base/pTSAction.Condition.Conditioner";
import { CCClass } from "cc";

const { ccclass, property  } = _decorator

interface _I {
    onReady(manager: pTSAction_Manager_Condition): void
}

@ccclass('pTSAction_Manager_Condition')
export class pTSAction_Manager_Condition extends pTSAction_Manager_Base<pTSAction_Condition_Base, _I> {

    @property({ type: pConst.ENUM })
    conditioner: string = ""
    protected _conditioner: pTSAction_Condition_Conditioner = null

    @property({ min: 0, type: CCInteger })
    loop: number = 1

    @property({ type: pTSAction_Condition_Looper_Base, visible() { return this.loop !== 1 } })
    looper: pTSAction_Condition_Looper_Base = null

    @property({ min: 0, type: CCInteger })
    intMaxRunTime: number = 1

    @property({ type: pTSAction_Condition_Base, override: true })
    contents: pTSAction_Condition_Base[] = []

    @editor_property()
    protected _runtime: number = 0;

    @editor_property()
    protected _isMarkedToBeStop: boolean = false;
    protected _map: Map<string, boolean> = new Map();
    protected _ticks: pFlex.IBinder[] = []

    focus(): void {
        CCClass.Attr.setClassAttr(this, 'conditioner', 'enumList', pTSAction_Condition_Conditioner.enums())
    }

    protected async _init(origin: Node) {
        this._conditioner = pTSAction_Condition_Conditioner.get(this.conditioner);
        this._check = this.intMaxRunTime > 0 ? () => this._runtime < this.intMaxRunTime : () => true

        const _promises = this._contents.map(async _content => {
            _content.on('onReady', this._onContentReady, this);
            _content.tick && this._ticks.push({ func: _content.tick, binder: _content });
            this._map.set(_content.uuid, false);

            await _content.ready;
            _content.init(origin);
        });

        await Promise.all(_promises);
    }

    protected _onContentReady(_content: pTSAction_Condition_Base) {
        pGlobal.log({ level: "DEV", group: "pTSAction-Manager" }, `[pTSAction_Manager_Condition] >> ContentReady >>`, _content.name, _content.uuid, this._map);
        if(!_content) return;

        this._map.set(_content.uuid, true);
        this._conditioner.check(this._map) && this._ready();
    }

    protected _ready() {
        if(this._isMarkedToBeStop) return;
        if(!this._check()) return

        this._runtime++;
        this.emit('onReady', this);
        //this._driver.invoke('OnReady');

        if(!this._check()) return
        if(this.looper) this.looper.reset(this).then(_status => _status && this._reset())
        else this._reset();
    }

    protected _check?(): boolean

    tick(dt: number) {
        pClass.emit(this._ticks, dt);
    }

    protected _reset() {
        this._contents.forEach(_content => {
            _content.reset();
            this._map.set(_content.uuid, false)
        });
    }

    protected _stop(): void {
        this._isMarkedToBeStop = true;
        this._contents.forEach(_content => _content.stop());
    }

    protected _released(): void {
        this._contents.forEach(_content => _content.off('onReady', this._onContentReady, this));
    }


}
