export function installUi({req,S,rpc}){
const world=req('WorldChatModel').WorldChatModel;
    function fixUI() {
      for (const name of ["ChatConentBtn", "TeamChatUI", "AchieveUI"])
        {
          const klass = req(name)[name],
            p = klass?.prototype;
          if (!p || p.localFixed) continue;
          p.localFixed = true;
          if (name === "ChatConentBtn") {
            const update=p.update;p.update=function(dt){this.maxLength=Infinity;this.edt?.getComponent(cc.EditBox)&&(this.edt.getComponent(cc.EditBox).maxLength=-1);return update?.call(this,dt);};
            p.onSendClickEvent = function () {
              const edt = this.edt.getComponent(cc.EditBox),
                text = edt.string;
              if (!text.trim()) return;
              world.reqChannelChatMsg(
                this.chatTableType ? world.curFriendId : 0,
                "s/" +
                  req("RoleOtherInfo").RoleOtherInfo.changeInputWordStr(text),
              );
              edt.string = "";
            };
            p.onClickGIF = function (event) {
              this.expressBg.active =
                this.mask.active =
                this.expressBg1.active =
                  false;
              world.reqChannelChatMsg(
                this.chatTableType ? world.curFriendId : 0,
                "g/#" + (1000 * this.realType + Number(event.node.tag1)),
              );
            };
          } else if (name === "TeamChatUI"){
            const update=p.update;p.update=function(dt){for(const e of [this.editor_0,this.editor_1])if(e)e.maxLength=-1;return update?.call(this,dt);};
            p.onSendChatMsg = function () {
              const edt = this.teamChatting ? this.editor_1 : this.editor_0;
              if (!edt.string.trim()) return;
              world.reqChannelChatMsg(
                0,
                "s/" +
                  req("RoleOtherInfo").RoleOtherInfo.changeInputWordStr(
                    edt.string,
                  ),
              );
              edt.string = "";
              this.checkTeamChatting(this.teamChatting);
            };
          }
          else {
            const get = p.getPayerTitleData;
            p.getPayerTitleData = function (page) {
              return get
                .call(this, page)
                .filter((t) => S.allowedTitles?.has(t.id));
            };
          }
        }
    }
    fixUI();


}
