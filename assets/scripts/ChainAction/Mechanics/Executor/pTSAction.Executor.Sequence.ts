import { Node, Tween, _decorator } from "cc";
import { pTSAction_Mechanic_Base } from "../../Base/pTSAction.Mechanic.Base";
import { pTSAction_Mechanic_Executor } from "../../Base/pTSAction.Mechanic.Executor";

const { ccclass } = _decorator;

@ccclass('pTSAction_Executor_Sequence')
@pTSAction_Mechanic_Executor.register()
export class pTSAction_Executor_Sequence extends pTSAction_Mechanic_Executor {
    generate(tween: Tween<Node>, contents: pTSAction_Mechanic_Base[]): Tween<Node> {
        for(const _content of contents) {
            tween = _content.tween(tween);
        }
        return tween;
    }
}
