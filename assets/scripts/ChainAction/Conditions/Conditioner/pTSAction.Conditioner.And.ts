
import { _decorator } from "cc";
import { pTSAction_Condition_Conditioner } from "../../Base/pTSAction.Condition.Conditioner";

const { ccclass } = _decorator

@ccclass('pTSAction_Conditioner_And')
@pTSAction_Condition_Conditioner.register()
export class pTSAction_Conditioner_And extends pTSAction_Condition_Conditioner {
    check(map: Map<string, boolean>): boolean {
        for(const _status of map.values()) {
            if(!_status) return false
        }
        return true;
    }
}
