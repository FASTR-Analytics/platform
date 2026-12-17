import { t3 } from "lib";
import { type AlertComponentProps, ModalContainer } from "panther";
import { For } from "solid-js";

type Section = { heading: string; paragraphs: string[] };

function sections(): Section[] {
  return [
    {
      heading: t3({
        en: "Needs AI verification",
        fr: "Vérification par l'IA requise",
        pt: "Requer verificação pela IA",
      }),
      paragraphs: [
        t3({
          en:
            "Neither the AI assistant nor a person has checked the indicator since it, or the survey data it uses, last changed. An indicator that a person adds is at this state.",
          fr:
            "L'indicateur n'a été vérifié ni par l'assistant IA ni par une personne depuis sa dernière modification ou depuis la dernière modification des données d'enquête qu'il utilise. Un indicateur ajouté par une personne est dans cet état.",
          pt:
            "O indicador não foi verificado nem pelo assistente de IA nem por uma pessoa desde a última alteração do indicador ou dos dados do inquérito que usa. Um indicador que uma pessoa adiciona fica neste estado.",
        }),
      ],
    },
    {
      heading: t3({
        en: "Needs human verification",
        fr: "Vérification humaine requise",
        pt: "Requer verificação humana",
      }),
      paragraphs: [
        t3({
          en:
            'The AI assistant has checked the indicator and may have changed it. The AI has left a note for the person who checks it next, and has said how closely to check it: "Check closely" or "Quick check". An indicator that the AI adds or changes on the HFA indicators page is at this state. In the editor, the AI\'s changes stay unsaved until you save them, and then count as your own changes.',
          fr:
            "L'assistant IA a vérifié l'indicateur et l'a peut-être modifié. L'IA a laissé une note pour la personne qui le vérifiera ensuite, et a indiqué avec quelle attention le vérifier : « à examiner de près » ou « vérification rapide ». Un indicateur que l'IA ajoute ou modifie depuis la page des indicateurs HFA est dans cet état. Dans l'éditeur, les modifications de l'IA ne sont pas sauvegardées tant que vous ne les sauvegardez pas, et comptent alors comme vos propres modifications.",
          pt:
            "O assistente de IA verificou o indicador e pode tê-lo alterado. A IA deixou uma nota para a pessoa que o vai verificar a seguir e indicou com que atenção deve ser verificado: «verificar com atenção» ou «verificação rápida». Um indicador que a IA adiciona ou altera na página dos indicadores HFA fica neste estado. No editor, as alterações da IA só ficam guardadas quando as guardar, e passam então a contar como alterações suas.",
        }),
      ],
    },
    {
      heading: t3({ en: "Verified", fr: "Vérifié", pt: "Verificado" }),
      paragraphs: [
        t3({
          en:
            'A person has checked the indicator and clicked "Mark as verified".',
          fr:
            "Une personne a vérifié l'indicateur et a cliqué sur « Marquer comme vérifié ».",
          pt:
            "Uma pessoa verificou o indicador e clicou em «Marcar como verificado».",
        }),
      ],
    },
    {
      heading: t3({
        en: "Checking indicators",
        fr: "Vérifier les indicateurs",
        pt: "Verificar os indicadores",
      }),
      paragraphs: [
        t3({
          en:
            'Only users with the "Configure data" permission see the buttons below and can open an indicator in the editor.',
          fr:
            "Seuls les utilisateurs qui ont le droit d'accès « Configurer les données » voient les boutons ci-dessous et peuvent ouvrir un indicateur dans l'éditeur.",
          pt:
            "Só os utilizadores com a permissão «Configurar os dados» veem os botões abaixo e podem abrir um indicador no editor.",
        }),
        t3({
          en:
            'The "Ask the AI to verify" button, in the box above the table, opens the AI assistant and asks it to check every indicator that needs AI verification, then to add indicators for the survey variables that no indicator uses, where a similar indicator can be used as a model.',
          fr:
            "Le bouton « Demander à l'IA de vérifier », dans l'encadré au-dessus du tableau, ouvre l'assistant IA et lui demande de vérifier chaque indicateur qui nécessite une vérification par l'IA, puis d'ajouter des indicateurs pour les variables de l'enquête qu'aucun indicateur n'utilise, lorsqu'un indicateur semblable peut servir de modèle.",
          pt:
            "O botão «Pedir à IA para verificar», na caixa acima da tabela, abre o assistente de IA e pede-lhe que verifique cada indicador que requer verificação pela IA e que depois adicione indicadores para as variáveis do inquérito que nenhum indicador usa, quando um indicador semelhante pode servir de modelo.",
        }),
        t3({
          en:
            'The "Verify AI edits" button, in the same box, opens the indicators that need human verification in the editor, one after another. For each one, read the AI\'s note. If the AI added or changed the indicator, click "Show changes" to see what the AI did. Correct anything that is wrong, then click "Mark as verified". This saves your corrections, marks the indicator as verified and opens the next one, if there is one.',
          fr:
            "Le bouton « Vérifier les modifications de l'IA », dans le même encadré, ouvre dans l'éditeur, l'un après l'autre, les indicateurs qui nécessitent une vérification humaine. Pour chacun, lisez la note de l'IA. Si l'IA a ajouté ou modifié l'indicateur, cliquez sur « Afficher les modifications » pour voir ce que l'IA a fait. Corrigez ce qui est faux, puis cliquez sur « Marquer comme vérifié ». Cela sauvegarde vos corrections, marque l'indicateur comme vérifié et ouvre l'indicateur suivant, s'il y en a un.",
          pt:
            "O botão «Verificar as alterações da IA», na mesma caixa, abre no editor, um após o outro, os indicadores que requerem verificação humana. Para cada um, leia a nota da IA. Se a IA adicionou ou alterou o indicador, clique em «Mostrar alterações» para ver o que a IA fez. Corrija o que estiver errado e clique em «Marcar como verificado». Isto guarda as suas correções, marca o indicador como verificado e abre o indicador seguinte, se houver.",
        }),
        t3({
          en:
            'The "Mark as verified" button is in the editor of every indicator, so a person can verify an indicator without the AI checking it first.',
          fr:
            "« Marquer comme vérifié » se trouve dans l'éditeur de chaque indicateur : une personne peut donc vérifier un indicateur sans que l'IA l'ait vérifié avant.",
          pt:
            "«Marcar como verificado» está no editor de cada indicador, por isso uma pessoa pode verificar um indicador sem que a IA o tenha verificado antes.",
        }),
      ],
    },
    {
      heading: t3({
        en: 'What sends an indicator back to "Needs AI verification"',
        fr: "Ce qui renvoie un indicateur à « Vérification par l'IA requise »",
        pt: "O que faz um indicador voltar a «Requer verificação pela IA»",
      }),
      paragraphs: [
        t3({
          en:
            'These send an indicator back to "Needs AI verification": saving it with "Save" or "Save and close"; "Import Excel" with "Replace all existing", which replaces every indicator; deleting a service category the indicator has, or changing that service category\'s ID; importing survey data for a time point the indicator has code for, because new data can change what the code gives.',
          fr:
            "Ces actions renvoient un indicateur à « Vérification par l'IA requise » : le sauvegarder avec « Sauvegarder » ou « Sauvegarder et quitter » ; utiliser « Importer Excel » avec « Remplacer tous les existants », qui remplace tous les indicateurs ; supprimer une catégorie de service de l'indicateur, ou changer l'identifiant de cette catégorie de service ; importer des données d'enquête pour un point temporel où l'indicateur a un code, car de nouvelles données peuvent changer le résultat du code.",
          pt:
            "Estas ações fazem um indicador voltar a «Requer verificação pela IA»: guardá-lo com «Guardar» ou «Guardar e fechar»; usar «Importar Excel» com «Substituir todos os existentes», que substitui todos os indicadores; eliminar uma categoria de serviço do indicador, ou mudar o ID dessa categoria de serviço; importar dados do inquérito para um ponto temporal em que o indicador tem código, porque novos dados podem mudar o resultado do código.",
        }),
        t3({
          en:
            "Other changes, such as deleting a category or sub-category, adding or renaming a time point, or changing variant groups, leave the state as it is.",
          fr:
            "Les autres changements, comme supprimer une catégorie ou une sous-catégorie, ajouter ou renommer un point temporel, ou modifier les groupes de variantes, ne changent pas l'état.",
          pt:
            "As outras alterações, como eliminar uma categoria ou subcategoria, adicionar ou mudar o nome de um ponto temporal, ou alterar os grupos de variantes, não mudam o estado.",
        }),
      ],
    },
  ];
}

export function HfaVerificationInfoModal(
  p: AlertComponentProps<{}, undefined>,
) {
  return (
    <ModalContainer
      width="2xl"
      title={t3({
        en: "How verification works",
        fr: "Fonctionnement de la vérification",
        pt: "Como funciona a verificação",
      })}
      onClose={{ kind: "close", onClick: () => p.close(undefined) }}
    >
      <div class="ui-spy text-sm">
        <div class="text-xs">
          {t3({
            en:
              "The Verification column shows how far each indicator has been checked. Usually the AI assistant checks an indicator first, and then a person checks it.",
            fr:
              "La colonne Vérification indique où en est la vérification de chaque indicateur. En général, l'assistant IA vérifie d'abord l'indicateur, puis une personne le vérifie.",
            pt:
              "A coluna Verificação mostra em que ponto está a verificação de cada indicador. Normalmente, o assistente de IA verifica primeiro o indicador e depois uma pessoa verifica-o.",
          })}
        </div>
        <For each={sections()}>
          {(section) => (
            <div class="ui-spy-sm">
              <div class="ui-text-heading">{section.heading}</div>
              <For each={section.paragraphs}>
                {(paragraph) => <div>{paragraph}</div>}
              </For>
            </div>
          )}
        </For>
      </div>
    </ModalContainer>
  );
}
