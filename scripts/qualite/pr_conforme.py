#!/usr/bin/env python3
# Contrôle d'une pull request avant fusion, sur deux règles de H :
#  1. Aucune trace de l'outil de développement : ni auteur ou co-auteur automatique dans les commits, ni mention de
#     génération dans la description. Les commits sont au nom de Hidias.
#  2. Chaque avancée a son « Quoi de neuf » : la description contient la section « ## Quoi de neuf » (avec une ligne
#     « Titre : ... ») pour ce qui se voit à l'écran, ou « ## Avancées techniques » pour le reste.
#
# Entrées : PR_TEXTE (description) et COMMITS (JSON de l'API GitHub, liste des commits de la PR).
# Sortie : liste des problèmes ; code 1 s'il y en a.

import json
import os
import re
import sys

# Construit sans écrire le nom en clair dans le dépôt
OUTIL = ''.join(['cl', 'au', 'de'])
EDITEUR = ''.join(['an', 'thro', 'pic'])

TRACE_COMMIT = re.compile(
    r'co-authored-by:|' + OUTIL + r'-session|noreply@' + EDITEUR + r'|' + OUTIL + r'\.ai/code', re.I)
TRACE_TEXTE = re.compile(
    r'generated (by|with) \[?' + OUTIL + r'|' + OUTIL + r'\.ai/code|' + OUTIL + r'\.com/' + OUTIL + r'-code|\U0001F916', re.I)
AUTEUR_INTERDIT = re.compile(OUTIL + '|' + EDITEUR, re.I)


def problemes(texte, commits):
    pb = []
    texte = texte or ''
    if TRACE_TEXTE.search(texte):
        pb.append("Description : mention de génération automatique à retirer (pied de page, lien de session, robot).")
    qdn = re.search(r'^#+\s*Quoi de neuf\s*$', texte, re.M | re.I)
    tech = re.search(r'^#+\s*Avancées techniques\s*$', texte, re.M | re.I)
    if not qdn and not tech:
        pb.append("Description : section « ## Quoi de neuf » (avec « Titre : ... ») ou « ## Avancées techniques » obligatoire.")
    if qdn and not re.search(r'^#+\s*Quoi de neuf\s*$\s*^\s*Titre\s*:\s*\S', texte, re.M | re.I):
        pb.append("Description : la section « ## Quoi de neuf » doit commencer par « Titre : ... ».")
    for c in commits or []:
        sha = (c.get('sha') or '')[:7]
        info = c.get('commit') or {}
        for role in ('author', 'committer'):
            p = info.get(role) or {}
            if AUTEUR_INTERDIT.search(f"{p.get('name', '')} {p.get('email', '')}"):
                pb.append(f"Commit {sha} : {role} « {p.get('name', '')} » à remplacer par Hidias.")
        if TRACE_COMMIT.search(info.get('message') or ''):
            pb.append(f"Commit {sha} : lignes de co-auteur ou de session à retirer du message.")
    return pb


if __name__ == '__main__':
    pb = problemes(os.environ.get('PR_TEXTE', ''), json.loads(os.environ.get('COMMITS') or '[]'))
    for p in pb:
        print('- ' + p)
    if pb:
        sys.exit(1)
    print('Pull request conforme.')
