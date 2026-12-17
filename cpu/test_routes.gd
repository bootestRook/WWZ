extends "res://tests/routes.gd"
## Reuse the same branching, concatenation and reversal as the Godot route suite.
func walk(label: String, path: Array) -> void:
	total += 1
	print("WEB_PATH ",JSON.stringify([label,path]))
