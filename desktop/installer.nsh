; Page « Mode de travail » : seul sur ce PC, ou relié à un serveur. Le choix est
; écrit dans %APPDATA%\Stemma84\mode.txt, lu par linked.cjs ; à la mise à jour,
; la page montre le choix en place. Une installation silencieuse (/S) n'écrit
; rien : l'application pose alors la question à son premier lancement.

!ifndef BUILD_UNINSTALLER
  !include nsDialogs.nsh
  Var stemmaMode
  Var stemmaAlone
  Var stemmaServer
!endif

!macro customPageAfterChangeDir
  Page custom stemmaModePage stemmaModeLeave

  Function stemmaModePage
    ${if} ${isUpdated}
      Abort
    ${endif}
    ${if} $stemmaMode == ""
      SetShellVarContext current
      ClearErrors
      FileOpen $0 "$APPDATA\${APP_FILENAME}\mode.txt" r
      ${ifNot} ${Errors}
        FileRead $0 $stemmaMode
        FileClose $0
      ${endif}
      ${if} $installMode == "all"
        SetShellVarContext all
      ${endif}
    ${endif}

    !insertmacro MUI_HEADER_TEXT "$(stemmaModeTitle)" "$(stemmaModeSubtitle)"
    nsDialogs::Create 1018
    Pop $0
    ${NSD_CreateRadioButton} 0 4u 100% 12u "$(stemmaAloneLabel)"
    Pop $stemmaAlone
    ${NSD_CreateLabel} 12u 18u 95% 26u "$(stemmaAloneText)"
    Pop $0
    ${NSD_CreateRadioButton} 0 54u 100% 12u "$(stemmaServerLabel)"
    Pop $stemmaServer
    ${NSD_CreateLabel} 12u 68u 95% 34u "$(stemmaServerText)"
    Pop $0
    ${NSD_CreateLabel} 0 112u 100% 20u "$(stemmaModeLater)"
    Pop $0
    ${if} $stemmaMode == "server"
      ${NSD_Check} $stemmaServer
    ${else}
      ${NSD_Check} $stemmaAlone
    ${endif}
    nsDialogs::Show
  FunctionEnd

  Function stemmaModeLeave
    ${NSD_GetState} $stemmaServer $0
    ${if} $0 == ${BST_CHECKED}
      StrCpy $stemmaMode "server"
    ${else}
      StrCpy $stemmaMode "alone"
    ${endif}
  FunctionEnd
!macroend

!macro customInstall
  ${if} $stemmaMode != ""
    SetShellVarContext current
    CreateDirectory "$APPDATA\${APP_FILENAME}"
    ClearErrors
    FileOpen $0 "$APPDATA\${APP_FILENAME}\mode.txt" w
    ${ifNot} ${Errors}
      FileWrite $0 $stemmaMode
      FileClose $0
    ${endif}
    ${if} $installMode == "all"
      SetShellVarContext all
    ${endif}
  ${endif}
!macroend

; Dernière page de l'installateur : l'application est installée, et une phrase
; sobre dit comment participer au projet ou le soutenir. Rien n'est ouvert sans
; un clic, et une installation silencieuse (/S) ne montre aucune page.
; Le lien mène à la page du dépôt (README) : le lien de don n'est écrit que là.

!macro customFinishPage
  Function StartApp
    ${if} ${isUpdated}
      StrCpy $1 "--updated"
    ${else}
      StrCpy $1 ""
    ${endif}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  FunctionEnd

  !define MUI_FINISHPAGE_TEXT_LARGE
  !define MUI_FINISHPAGE_TEXT "$(stemmaFinish)"
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !define MUI_FINISHPAGE_LINK "$(stemmaSupport)"
  !define MUI_FINISHPAGE_LINK_LOCATION "$(stemmaSupportUrl)"
  !insertmacro MUI_PAGE_FINISH
!macroend

; Après le chargement des langues : les textes, en français et en anglais.
!macro customHeader
  !ifndef BUILD_UNINSTALLER
    LangString stemmaModeTitle ${LANG_FRENCH} "Mode de travail"
    LangString stemmaModeTitle ${LANG_ENGLISH} "Working mode"
    LangString stemmaModeSubtitle ${LANG_FRENCH} "Où se trouve votre arbre ?"
    LangString stemmaModeSubtitle ${LANG_ENGLISH} "Where is your tree?"
    LangString stemmaAloneLabel ${LANG_FRENCH} "Seul sur ce PC"
    LangString stemmaAloneLabel ${LANG_ENGLISH} "On this PC only"
    LangString stemmaAloneText ${LANG_FRENCH} "L'arbre et les images sont sur ce PC. Tout marche sans serveur et sans Internet."
    LangString stemmaAloneText ${LANG_ENGLISH} "The tree and the images are on this PC. Everything works without a server or the Internet."
    LangString stemmaServerLabel ${LANG_FRENCH} "Relié à mon serveur Stemma84"
    LangString stemmaServerLabel ${LANG_ENGLISH} "Linked to my Stemma84 server"
    LangString stemmaServerText ${LANG_FRENCH} "Vous travaillez sur l'arbre du serveur, avec le même compte que dans le navigateur. Sans connexion, vous continuez sur une copie, envoyée au serveur à votre retour."
    LangString stemmaServerText ${LANG_ENGLISH} "You work on the server's tree, with the same account as in the browser. Without a connection, you carry on with a copy, sent to the server when you are back."
    LangString stemmaModeLater ${LANG_FRENCH} "Ce choix se change ensuite dans l'application : menu Fichier, Mode de travail."
    LangString stemmaModeLater ${LANG_ENGLISH} "You can change this later in the application: File menu, Working mode."
    LangString stemmaFinish ${LANG_FRENCH} "Stemma84 est installé sur votre ordinateur.$\r$\n$\r$\nStemma84 est libre et gratuit, développé par un passionné sur son temps libre. Vos retours et vos idées sont les bienvenus. Un don, si vous le souhaitez, aide à le faire avancer."
    LangString stemmaFinish ${LANG_ENGLISH} "Stemma84 is installed on your computer.$\r$\n$\r$\nStemma84 is free and open source, developed by an enthusiast in their spare time. Your feedback and ideas are welcome. A donation, if you wish, helps keep it moving."
    LangString stemmaSupport ${LANG_FRENCH} "Participer ou soutenir le projet"
    LangString stemmaSupport ${LANG_ENGLISH} "Take part or support the project"
    LangString stemmaSupportUrl ${LANG_FRENCH} "https://github.com/brice30/stemma84#participer-et-soutenir-le-projet"
    LangString stemmaSupportUrl ${LANG_ENGLISH} "https://github.com/brice30/stemma84/blob/main/README.en.md#contribute-and-support-the-project"
  !endif
!macroend
