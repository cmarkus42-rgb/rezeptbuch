#!/bin/sh
# pocketbase mit den Ordnern dieses Pakets; so heißen auch die Befehle: buch-db konto anlegen anna
exec pocketbase "$@" --dir=/daten --migrationsDir=/buch/pb_migrations --hooksDir=/buch/pb_hooks --automigrate=false --hooksWatch=false
