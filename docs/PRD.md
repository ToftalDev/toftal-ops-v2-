# TOFTAL TECHNOLOGIES — Toftal OPS / Master OPS

**Product Requirements Document**
Version 0.1 — Mai 2026
DOCUMENT CONFIDENTIEL

---

## 1. Vision & Objectifs

### Contexte
Toftal Technologies est une entreprise tech en croissance rapide, opérant sur deux activités principales : le développement de produits SaaS (ERP AI pour PME africaines, Toftal Clip) et le consulting ERP pour clients externes. L'équipe est composée de consultants terrain, de profils métier et d'une direction impliquée dans l'opérationnel quotidien.

Dans ce contexte de croissance, l'information est fragmentée : les updates projets circulent sur WhatsApp, les données financières sont dans des fichiers isolés, et il n'existe aucune vue consolidée permettant de piloter avec clarté.

### Problème central
Aucun outil actuel ne permet de répondre simplement aux questions suivantes :
- Est-ce qu'on brûle du cash ou on en génère ?
- Est-ce que les consultants sont productifs et bien alloués ?
- Est-ce que les projets clients avancent ou ils dérivent ?
- Est-ce que le marketing produit des résultats ou tourne à vide ?
- Est-ce que la production interne alimente la machine ou elle est à l'arrêt ?

### Solution
Toftal OPS / Master OPS est un outil de performance d'entreprise conçu pour Toftal Technologies. Il se compose de deux interfaces complémentaires :

- **Toftal OPS** — interface équipe. Les collaborateurs travaillent dedans au quotidien : tâches, updates, livrables. Le système capte la performance sans imposer de reporting supplémentaire.
- **Master OPS** — interface direction. La direction lit les signaux de performance en temps réel — sans chercher, sans demander. La réponse est là.

### Principes directeurs
- Saisie légère pour l'équipe. Visibilité maximale pour la direction.
- L'IA n'est pas une feature. C'est la colonne vertébrale du produit.
- Le vrai défi : capter la donnée de performance sans que l'équipe ait l'impression de faire du reporting.
- Un outil simple que tout le monde utilise bat un outil parfait que personne n'ouvre.

### Objectifs V1
- Donner à la direction une vue temps réel sur la performance globale de Toftal
- Suivre les projets d'implémentation ERP clients — avancement, budget, ressources, tâches
- Remplacer WhatsApp et Excel comme canal de reporting interne
- Intégrer l'IA comme levier d'adoption et d'intelligence décisionnelle

### Roadmap

**V1 — Voir**
Axe Projets uniquement. Saisie manuelle dans l'app PWA. Briefing IA quotidien pour la direction.

**V2 — Comprendre**
Marketing + Production interne. Saisie vocale. Chat IA sur Master OPS.

**V3 — Décider**
Finance quand le RAF est en place. ROI par projet. Bot WhatsApp. Recommandations IA avancées.

**V4 — Scaler**
Types de projets configurables. Intégration Toftal App. Pipeline commercial.

---

## 2. Utilisateurs & Profils

La plateforme distingue deux grandes catégories d'utilisateurs :
- **Contributeurs** — ils alimentent la plateforme au quotidien via des saisies simples et rapides
- **Pilotes** — ils consomment les données consolidées pour prendre des décisions

Certains profils sont les deux à la fois.

### Profils V1

**Direction / Cofondateurs** — Pilotes principaux
- Besoin : Savoir en permanence si Toftal performe. Recevoir des recommandations IA sans avoir à chercher.
- Interface : Master OPS
- Saisie : Minimale

**Responsable des Opérations** — Pilote opérationnel + Contributeur
- Besoin : Piloter les trois axes au quotidien, produire le reporting direction, détecter les alertes. En tant que PM de Toftal App, saisit également l'avancement produit — roadmap, sprints, décisions clés.
- Interface : Master OPS + Toftal OPS
- Saisie : Modérée à élevée

**Consultants ERP** — Contributeurs terrain
- Besoin : Déclarer rapidement l'avancement de leurs projets clients, signaler les blocages. Zéro friction — idéalement via saisie vocale ou texte libre dans l'app.
- Interface : Toftal OPS
- Saisie : Quotidienne, ultra-légère

**Chef de Projet Odoo** — Contributeur + Pilote partiel
- Besoin : Suivre l'avancement global des projets d'implémentation, coordonner les consultants, identifier les retards.
- Interface : Toftal OPS + vue Projets dans Master OPS
- Saisie : Modérée

**RAF** — Contributeur finance
- Besoin : Renseigner les données financières par projet — enveloppe, facturé, encaissé. Ces données alimentent automatiquement la vue direction.
- Interface : Toftal OPS, section Finance projet
- Saisie : Régulière
- Note : Disponible en V3 — RAF en cours de recrutement

**Marketing** — Contributeur
- Besoin : Déclarer le contenu en cours, publié, et les métriques de performance.
- Interface : Toftal OPS, section Marketing
- Saisie : Hebdomadaire
- Note : Disponible en V2

### Profils V2
Commerciaux — suivi pipeline et prospects

---

## 3. Périmètre

### Modèle de projet universel
Tout dans Toftal OPS / Master OPS est un projet. Qu'il s'agisse d'une implémentation ERP, d'un podcast ou d'une campagne marketing — chaque projet partage la même structure de base :
- Tâches avec responsables et droits
- Budget alloué et consommé
- Livrables attendus
- Métriques de performance propres au type
- Décision en bout de course — continuer, scaler, couper

### Types de projets préconfigurés
- Projet d'implémentation ERP — client externe
- Projet produit — Toftal App, Toftal Clip
- Production vidéo — contenu court, témoignage client
- Podcast — épisode Références ou format cofondateurs
- Campagne marketing — ensemble de contenus autour d'un objectif

Configurable par le Super Admin — création, modification et archivage de types de projets sans toucher au code. Chaque template définit ses tâches par défaut, champs de suivi, métriques, droits par profil et critères de décision direction.

### V1 — Axe Projets

**Toftal OPS — Terrain**
- Création d'un projet depuis un template
- Suivi des tâches — créées, en cours, terminées, bloquées
- Saisie quotidienne ultra-légère — trois champs maximum
- Signalement de blocages

**Master OPS — Direction**
- Vue synthétique de tous les projets actifs
- Budget alloué vs consommé par projet
- Ressources assignées, charge, disponibilité
- Alertes automatiques — dépassement budget, retard, inactivité +3 jours
- Briefing IA quotidien — état de Toftal en un paragraphe chaque matin

### V2 — Marketing & Communication + Production Interne

**Toftal OPS**
- Déclaration du contenu en cours — type, responsable, statut, deadline
- Suivi des productions — vidéos, podcasts, étapes de fabrication
- Saisie vocale — l'IA structure et range automatiquement
- Validation de la saisie IA avant enregistrement

**Master OPS**
- Vue pipeline contenu et productions
- Métriques par contenu — vues, reach, engagement, leads générés
- ROI par production — investissement vs résultats
- Chat IA — interroger les projets en langage naturel
- Recommandations IA — cadence, cohérence, alertes

### V3 — Finance
Disponible uniquement quand le RAF est en place et opérationnel.

**Toftal OPS**
- Saisie des données financières par projet
- Suivi facturation et encaissements
- Bot WhatsApp — collecte automatique des updates équipe

**Master OPS**
- Vue financière globale — facturé, encaissé, en retard
- ROI par projet et par type de projet
- Recommandations IA avancées — arbitrages, décisions de couper

### V4 — Scale
- Types de projets entièrement configurables par Super Admin
- Intégration Toftal App comme source de données
- Pipeline commercial et gestion des prospects

### Le rôle de l'IA

**Côté équipe — Réduire la friction**
- Incitation proactive — rappels personnalisés si pas d'update
- Saisie vocale ou texte libre — l'IA structure et enregistre automatiquement
- Suggestions contextuelles basées sur l'historique individuel

**Côté direction — Transformer la donnée en décision**
- Briefing automatique quotidien — état de Toftal en un paragraphe chaque matin
- Détection de signaux faibles avant qu'ils deviennent des problèmes
- Recommandations actionnables — réallocation, relances, arbitrages
- Analyse ROI automatique par projet et par type

### Hors scope définitif
- Intégration Odoo
- Gestion RH et congés
- Gestion documentaire
- Comptes partagés

---

## 4. Sécurité & Confidentialité

Chaque utilisateur voit exactement ce dont il a besoin pour faire son travail — rien de plus, rien de moins. Tout accès est tracé.

### Authentification
- Connexion uniquement par email professionnel Toftal
- Double authentification obligatoire pour les profils Pilote et Super Admin
- Session active 24h sur appareil personnel
- Déconnexion automatique si changement d'appareil détecté ou révocation manuelle
- Révocation d'accès instantanée par le Super Admin

### Ré-authentification obligatoire pour
- Modifier une enveloppe budgétaire
- Accéder aux métriques financières
- Exporter des données
- Révoquer l'accès d'un utilisateur

### Isolation des données
- Un consultant ne voit que ses projets assignés
- Les données financières sont accessibles uniquement aux profils Pilote, Manager senior et RAF
- Les métriques comparatives entre consultants sont réservées aux Managers et Pilotes
- Le briefing IA quotidien est envoyé uniquement aux Pilotes

### Base de données
- Row Level Security activé sur toutes les tables Supabase
- Données sensibles chiffrées au repos
- Logs d'accès complets — visibles uniquement par le Super Admin

### IA & Données
- Aucune donnée client nominative dans les prompts — anonymisation systématique, IDs internes uniquement
- API Claude en mode zéro rétention de données
- Validation obligatoire par le contributeur avant enregistrement de toute saisie structurée par l'IA

### PWA Mobile
- Aucune donnée sensible stockée localement sur l'appareil
- Pas d'accès aux données sensibles hors connexion
- Watermark avec nom de l'utilisateur sur les écrans financiers et Master OPS

---

## 5. Rôles & Droits

### Définition des rôles

**Super Admin**
- Configuration totale de la plateforme
- Gestion des utilisateurs et des accès
- Accès logs complets et export de données
- Accès total Master OPS et Toftal OPS
- Profil V1 : Responsable des Opérations

**Pilote**
- Accès complet Master OPS
- Réception du briefing IA quotidien
- Accès chat IA Master OPS
- Lecture uniquement — pas de saisie
- Profils : Direction / Cofondateurs

**Manager**
- Accès Master OPS sur son périmètre
- Saisie et modification dans Toftal OPS sur son périmètre
- Assignation de tâches
- Validation des saisies IA
- Profils : Responsable des Opérations, Chef de Projet Odoo

**Contributeur**
- Accès Toftal OPS uniquement
- Voit et saisit uniquement sur ses projets assignés
- Pas d'accès aux données financières ni aux métriques comparatives
- Profils : Consultants ERP, RAF, Marketing

### Matrice des droits

| Action | Super Admin | Pilote | Manager | Contributeur |
|---|---|---|---|---|
| Voir Master OPS complet | ✅ | ✅ | ❌ | ❌ |
| Voir Master OPS (périmètre) | ✅ | ✅ | ✅ | ❌ |
| Chat IA Master OPS | ✅ | ✅ | ❌ | ❌ |
| Briefing quotidien | ✅ | ✅ | ❌ | ❌ |
| Voir données financières | ✅ | ✅ | ✅ | ❌ |
| Voir performances équipe | ✅ | ✅ | ✅ | ❌ |
| Voir ses performances | ✅ | ✅ | ✅ | ✅ |
| Saisir dans Toftal OPS | ✅ | ❌ | ✅ | ✅ |
| Assigner des tâches | ✅ | ❌ | ✅ | ❌ |
| Configurer templates | ✅ | ❌ | ❌ | ❌ |
| Gérer utilisateurs | ✅ | ❌ | ❌ | ❌ |
| Exporter données | ✅ | ❌ | ❌ | ❌ |
| Révoquer accès | ✅ | ❌ | ❌ | ❌ |

---

## 6. Principes d'Architecture

- **Autonome et durable** — la plateforme tourne sur sa propre base de données (Supabase). Elle n'est pas dépendante d'Odoo.
- **Modulaire** — conçue pour se connecter à Toftal App comme source de données quand celle-ci sera prête, sans reconstruction.
- **Mobile first / PWA** — conçue pour le mobile en priorité. Installable directement, accessible partout. Zéro friction d'accès.
- **WhatsApp-first pour les contributeurs (V3)** — le bot WhatsApp viendra en complément de l'app, pas en remplacement.
- **IA-native** — l'IA est intégrée dès la conception, pas ajoutée après.

---

Document confidentiel — Toftal Technologies — Mai 2026
