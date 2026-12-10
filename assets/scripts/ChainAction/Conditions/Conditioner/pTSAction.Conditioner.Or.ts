
import { _decorator } from "cc";
import { pTSAction_Condition_Conditioner } from "../../Base/pTSAction.Condition.Conditioner";

const { ccclass } = _decorator

@ccclass('pTSAction_Conditioner_Or')
@pTSAction_Condition_Conditioner.register()
export class pTSAction_Conditioner_Or extends pTSAction_Condition_Conditioner {
    check(map: Map<string, boolean>): boolean {
        let _is = false;
        map.forEach(_status => _is = _status);
        return _is
    }
}
