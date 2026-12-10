import { _decorator } from "cc";
import { pTSAction_Base_Serialization } from "./pTSAction.Base.Serialization";

const { ccclass } = _decorator;

@ccclass('pTSAction_Condition_Conditioner')
export abstract class pTSAction_Condition_Conditioner extends pTSAction_Base_Serialization {
    abstract check(map: Map<string, boolean>): boolean
}
