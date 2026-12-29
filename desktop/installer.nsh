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
    LangString stemmaFinish ${LANG_FRENCH} "Stemma84 est installé sur votre ordinateur.$\r$\n$\r$\nStemma84 est libre et gratuit, développé par un passionné sur son temps libre. Vos retours et vos idées sont les bienvenus. Un don, si vous le souhaitez, aide à le faire avancer."
    LangString stemmaFinish ${LANG_ENGLISH} "Stemma84 is installed on your computer.$\r$\n$\r$\nStemma84 is free and open source, developed by an enthusiast in their spare time. Your feedback and ideas are welcome. A donation, if you wish, helps keep it moving."
    LangString stemmaSupport ${LANG_FRENCH} "Participer ou soutenir le projet"
    LangString stemmaSupport ${LANG_ENGLISH} "Take part or support the project"
    LangString stemmaSupportUrl ${LANG_FRENCH} "https://github.com/brice30/stemma84#participer-et-soutenir-le-projet"
    LangString stemmaSupportUrl ${LANG_ENGLISH} "https://github.com/brice30/stemma84/blob/main/README.en.md#contribute-and-support-the-project"
  !endif
!macroend
