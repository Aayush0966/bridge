import QtQuick
import Quickshell
import Quickshell.Io

// An optional, compact Hyprland surface. One long-lived event stream, no polling.
ShellRoot {
    PanelWindow {
        id: panel
        anchors { top: true; right: true }
        margins { top: 8; right: 12 }
        implicitWidth: chip.width
        implicitHeight: 38
        color: "transparent"
        exclusiveZone: 0
        property var info: ({})
        readonly property string cli: Quickshell.env("HOME") + "/.local/bin/bridge"

        Process {
            id: feed
            command: [panel.cli, "watch"]
            running: true
            stdout: SplitParser {
                onRead: line => panel.info = JSON.parse(line)
            }
            onExited: { panel.info = ({}); retry.restart() }
        }
        Timer { id: retry; interval: 5000; onTriggered: feed.running = true }

        Rectangle {
            id: chip
            height: 36
            width: content.implicitWidth + 30
            radius: 18
            color: hit.containsMouse ? "#20354a" : "#ed0a1424"
            border.color: panel.info.online ? "#5984f5da" : "#33435468"
            Behavior on width { NumberAnimation { duration: 200; easing.type: Easing.OutCubic } }
            Behavior on color { ColorAnimation { duration: 140 } }
            Row {
                id: content
                anchors.centerIn: parent
                spacing: 9
                Rectangle {
                    anchors.verticalCenter: parent.verticalCenter
                    width: 7; height: 7; radius: 4
                    color: panel.info.online ? "#84f5da" : "#8190a5"
                }
                Text {
                    color: "#f1f7ff"
                    font.pixelSize: 13
                    text: panel.info.input ? "Disable input" : panel.info.activity ||
                        (panel.info.online && panel.info.battery >= 0 ? "Bridge  " + panel.info.battery + "%" : "Bridge")
                }
            }
            MouseArea {
                id: hit
                anchors.fill: parent
                hoverEnabled: true
                cursorShape: Qt.PointingHandCursor
                onClicked: Quickshell.execDetached(panel.info.input ? [panel.cli, "disarm"] : [panel.cli])
            }
        }
    }
}
