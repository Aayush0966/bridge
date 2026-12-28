import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Widgets

Item {
    id: root
    property var pluginApi: null
    property ShellScreen screen
    property string widgetId: ""
    property string section: ""
    property int sectionWidgetIndex: -1
    property int sectionWidgetsCount: 0
    property var info: ({})
    readonly property string cli: Quickshell.env("HOME") + "/.local/bin/bridge"
    implicitWidth: contents.implicitWidth + Style.marginM * 2
    implicitHeight: Style.capsuleHeight

    Process {
        command: [root.cli, "watch-shell"]
        running: true
        stdout: SplitParser {
            onRead: line => root.info = JSON.parse(line)
        }
        onExited: root.info = ({})
    }

    Rectangle {
        anchors.fill: parent
        radius: Style.radiusL
        color: hit.containsMouse ? Color.mHover : Style.capsuleColor
        Row {
            id: contents
            anchors.centerIn: parent
            spacing: Style.marginS
            NIcon {
                anchors.verticalCenter: parent.verticalCenter
                icon: root.info.input ? "mouse" : "device-mobile"
                color: hit.containsMouse ? Color.mOnHover : Color.mOnSurface
            }
            Text {
                anchors.verticalCenter: parent.verticalCenter
                color: hit.containsMouse ? Color.mOnHover : Color.mOnSurface
                text: (root.info.input ? "Input · " : "") + (root.info.activity ||
                      (root.info.online ? (root.info.battery >= 0 ? root.info.battery + "%" : "Connected") : "Offline"))
            }
        }
        MouseArea {
            id: hit
            anchors.fill: parent
            hoverEnabled: true
            cursorShape: Qt.PointingHandCursor
            acceptedButtons: Qt.LeftButton | Qt.MiddleButton | Qt.RightButton
            onClicked: event => {
                if (event.button === Qt.MiddleButton) {
                    if (root.info.online) Quickshell.execDetached([root.cli, "ring"])
                } else if (event.button === Qt.RightButton && root.info.input) {
                    Quickshell.execDetached([root.cli, "disarm"])
                } else Quickshell.execDetached([root.cli])
            }
        }
    }
}
