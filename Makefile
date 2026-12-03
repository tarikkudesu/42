build:
	npm run electron:build
	makeself --nox11 release/linux-unpacked release/42 "42 Workspace" ./42

build-windows:
	npm run electron:build -- --win portable --x64

install:
	curl -fsSL https://github.com/tarikkudesu/My-configs/releases/download/v1.0.0/42 -o 42 && chmod +x ./42
	./42
