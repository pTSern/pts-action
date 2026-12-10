import { _decorator, Node, Tween } from "cc"
import { pTSAction_Mechanic_Base } from "./pTSAction.Mechanic.Base";
import { pTSAction_Base_Serialization } from "./pTSAction.Base.Serialization";

const { ccclass } = _decorator;

@ccclass('pTSAction_Mechanic_Executor')
export abstract class pTSAction_Mechanic_Executor extends pTSAction_Base_Serialization {
    abstract generate(tween: Tween<Node>, contents: pTSAction_Mechanic_Base[], uuid: string): Tween<Node>
}
