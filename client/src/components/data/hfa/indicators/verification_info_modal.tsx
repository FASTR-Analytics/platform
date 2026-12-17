import { t3 } from "lib";
import { type AlertComponentProps, ModalContainer } from "panther";
import { For, type JSX } from "solid-js";
import {
  VerificationBadge,
  type VerificationStage,
} from "./code_editor/mod.ts";

const STAGES: VerificationStage[] = [
  { state: "needs_ai_verification" },
  { state: "needs_human_verification", confidence: "check_closely" },
  { state: "needs_human_verification", confidence: "quick_check" },
  { state: "verified" },
];

function stageMeaning(s: VerificationStage): string {
  switch (s.state) {
    case "needs_ai_verification":
      return t3({
        en:
          "Nobody has checked it since the indicator last changed, or since the survey data it uses last changed.",
        fr:
          "Personne ne l'a vérifié depuis sa dernière modification ou celle des données d'enquête qu'il utilise.",
        pt:
          "Ninguém o verificou desde a última alteração do indicador ou dos dados do inquérito que usa.",
      });
    case "needs_human_verification":
      return s.confidence === "check_closely"
        ? t3({
          en:
            "The AI has checked it and may have changed it. Check it carefully.",
          fr: "L'IA l'a vérifié et l'a peut-être modifié. Examinez-le de près.",
          pt:
            "A IA verificou-o e pode tê-lo alterado. Verifique-o com atenção.",
        })
        : t3({
          en:
            "The AI has checked it and may have changed it. A quick check is enough.",
          fr:
            "L'IA l'a vérifié et l'a peut-être modifié. Une vérification rapide suffit.",
          pt:
            "A IA verificou-o e pode tê-lo alterado. Basta uma verificação rápida.",
        });
    case "verified":
      return t3({
        en: 'A person has checked it and clicked "Mark as verified".',
        fr:
          "Une personne l'a vérifié et a cliqué sur « Marquer comme vérifié ».",
        pt: "Uma pessoa verificou-o e clicou em «Marcar como verificado».",
      });
  }
}

function steps(): string[] {
  return [
    t3({
      en:
        'Click "Ask the AI to verify" in the box above the table. The AI assistant opens in a new conversation and works through the whole indicator set on its own: it checks each indicator that needs AI verification and fixes it or records it as right, adds indicators for the survey variables that no indicator uses, and puts the indicators in order. After each piece of work, it says what it changed. It asks you only what the survey cannot answer, and it asks you before it deletes anything. If it stops before it has finished, click the button again or ask the AI in the chat to continue: it picks up with the indicators that still need AI verification.',
      fr:
        "Cliquez sur « Demander à l'IA de vérifier » dans l'encadré au-dessus du tableau. L'assistant IA s'ouvre dans une nouvelle conversation et traite seul l'ensemble des indicateurs : il vérifie chaque indicateur qui nécessite une vérification par l'IA et le corrige ou le confirme tel quel, ajoute des indicateurs pour les variables de l'enquête qu'aucun indicateur n'utilise, et remet les indicateurs en ordre. Après chaque étape, il indique ce qu'il a modifié. Il ne vous pose que les questions auxquelles l'enquête ne permet pas de répondre, et il vous demande votre accord avant toute suppression. S'il s'arrête avant d'avoir terminé, cliquez à nouveau sur le bouton ou demandez-lui, dans la conversation, de continuer : il reprend avec les indicateurs qui nécessitent encore une vérification par l'IA.",
      pt:
        "Clique em «Pedir à IA para verificar» na caixa acima da tabela. O assistente de IA abre-se numa nova conversa e trata sozinho todo o conjunto de indicadores: verifica cada indicador que requer verificação pela IA e corrige-o ou confirma-o tal como está, adiciona indicadores para as variáveis do inquérito que nenhum indicador usa e põe os indicadores por ordem. Depois de cada etapa, diz o que alterou. Só lhe pergunta o que o inquérito não permite responder, e pede a sua confirmação antes de eliminar o que quer que seja. Se parar antes de terminar, clique novamente no botão ou peça à IA, na conversa, para continuar: retoma com os indicadores que ainda requerem verificação pela IA.",
    }),
    t3({
      en:
        'Click "Verify AI edits" in the same box. The first indicator that needs human verification opens in the editor.',
      fr:
        "Cliquez sur « Vérifier les modifications de l'IA » dans le même encadré. Le premier indicateur qui nécessite une vérification humaine s'ouvre dans l'éditeur.",
      pt:
        "Clique em «Verificar as alterações da IA» na mesma caixa. O primeiro indicador que requer verificação humana abre-se no editor.",
    }),
    t3({
      en:
        'Read the AI\'s note at the top of the editor. If there is a "Show changes" button, click it to see what the AI changed.',
      fr:
        "Lisez la note de l'IA en haut de l'éditeur. Si un bouton « Afficher les modifications » est présent, cliquez dessus pour voir ce que l'IA a modifié.",
      pt:
        "Leia a nota da IA no topo do editor. Se houver um botão «Mostrar alterações», clique nele para ver o que a IA alterou.",
    }),
    t3({
      en:
        'Fix anything that is wrong, then click "Mark as verified". This saves the indicator, marks it as verified and opens the next one, if there is one.',
      fr:
        "Corrigez ce qui est faux, puis cliquez sur « Marquer comme vérifié ». Cela sauvegarde l'indicateur, le marque comme vérifié et ouvre le suivant, s'il y en a un.",
      pt:
        "Corrija o que estiver errado e clique em «Marcar como verificado». Isto guarda o indicador, marca-o como verificado e abre o seguinte, se houver.",
    }),
  ];
}

function resetCauses(): string[] {
  return [
    t3({
      en:
        'Someone saves it with "Save" or "Save and close". This also applies when the AI made the changes in the editor.',
      fr:
        "Quelqu'un le sauvegarde avec « Sauvegarder » ou « Sauvegarder et quitter ». C'est aussi le cas quand c'est l'IA qui a fait les modifications dans l'éditeur.",
      pt:
        "Alguém o guarda com «Guardar» ou «Guardar e fechar». Isto também se aplica quando foi a IA a fazer as alterações no editor.",
    }),
    t3({
      en:
        'Someone uses "Import Excel" with "Replace all existing", which replaces every indicator.',
      fr:
        "Quelqu'un utilise « Importer Excel » avec « Remplacer tous les existants », qui remplace tous les indicateurs.",
      pt:
        "Alguém usa «Importar Excel» com «Substituir todos os existentes», que substitui todos os indicadores.",
    }),
    t3({
      en:
        "The indicator's category or sub-category, one of its service categories or a variant item it has code for is deleted, or the ID of one of its service categories changes.",
      fr:
        "La catégorie ou la sous-catégorie de l'indicateur, une de ses catégories de service ou un élément de variante pour lequel il a du code est supprimé, ou l'identifiant d'une de ses catégories de service change.",
      pt:
        "A categoria ou subcategoria do indicador, uma das suas categorias de serviço ou um item de variante para o qual tem código é eliminado, ou o ID de uma das suas categorias de serviço muda.",
    }),
    t3({
      en:
        "Survey data is imported for a time point that the indicator has code for, because new data can change the results of the code.",
      fr:
        "Des données d'enquête sont importées pour un point temporel pour lequel l'indicateur a du code, car de nouvelles données peuvent changer le résultat du code.",
      pt:
        "São importados dados do inquérito para um ponto temporal em que o indicador tem código, porque novos dados podem mudar o resultado do código.",
    }),
  ];
}

function Section(p: { heading: string; children: JSX.Element }) {
  return (
    <div class="ui-spy-sm">
      <div class="ui-text-heading">{p.heading}</div>
      {p.children}
    </div>
  );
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
      <div>
        {t3({
          en:
            "Each indicator is checked first by the AI assistant and then by a person. The Verification column shows which stage each indicator has reached.",
          fr:
            "Chaque indicateur est vérifié d'abord par l'assistant IA, puis par une personne. La colonne Vérification indique où en est chaque indicateur.",
          pt:
            "Cada indicador é verificado primeiro pelo assistente de IA e depois por uma pessoa. A coluna Verificação mostra em que ponto está cada indicador.",
        })}
      </div>
      <Section
        heading={t3({
          en: "What each state means",
          fr: "Ce que signifie chaque état",
          pt: "O que significa cada estado",
        })}
      >
        <div class="ui-gap-sm grid grid-cols-[auto_1fr] items-baseline">
          <For each={STAGES}>
            {(stage) => (
              <>
                <VerificationBadge verification={stage} />
                <div>{stageMeaning(stage)}</div>
              </>
            )}
          </For>
        </div>
      </Section>
      <Section
        heading={t3({
          en: "How to verify indicators",
          fr: "Comment vérifier les indicateurs",
          pt: "Como verificar os indicadores",
        })}
      >
        <ol class="ui-spy-sm list-decimal pl-5">
          <For each={steps()}>{(step) => <li>{step}</li>}</For>
        </ol>
        <div>
          {t3({
            en:
              'You can also open any indicator and click "Mark as verified" without asking the AI first. Only users with the "Configure data" permission see the buttons named above and can open an indicator in the editor.',
            fr:
              "Vous pouvez aussi ouvrir n'importe quel indicateur et cliquer sur « Marquer comme vérifié » sans passer d'abord par l'IA. Seuls les utilisateurs qui ont le droit d'accès « Configurer les données » voient les boutons cités plus haut et peuvent ouvrir un indicateur dans l'éditeur.",
            pt:
              "Também pode abrir qualquer indicador e clicar em «Marcar como verificado» sem pedir primeiro à IA. Só os utilizadores com a permissão «Configurar os dados» veem os botões indicados acima e podem abrir um indicador no editor.",
          })}
        </div>
      </Section>
      <Section
        heading={t3({
          en: "When an indicator needs checking again",
          fr: "Quand un indicateur doit être vérifié à nouveau",
          pt: "Quando um indicador tem de ser verificado novamente",
        })}
      >
        <div>
          {t3({
            en: 'It goes back to "Needs AI verification" when:',
            fr: "Il revient à « Vérification par l'IA requise » quand :",
            pt: "Volta a «Requer verificação pela IA» quando:",
          })}
        </div>
        <ul class="ui-spy-sm list-disc pl-5">
          <For each={resetCauses()}>{(cause) => <li>{cause}</li>}</For>
        </ul>
      </Section>
    </ModalContainer>
  );
}
