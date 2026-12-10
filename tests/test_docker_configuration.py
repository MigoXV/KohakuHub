import importlib.util
from pathlib import Path

import yaml


def load_script(name):
    path = Path(__file__).resolve().parents[1] / "scripts" / f"{name}.py"
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


generator = load_script("generate_docker_compose")
credentials = load_script("sync_lakefs_credentials")


def test_generated_compose_resolves_builds_and_data_from_docker_directory(tmp_path):
    root = tmp_path / "project"
    docker_dir = root / "docker"
    docker_dir.mkdir(parents=True)
    config_file = tmp_path / "config.ini"
    config_file.write_text("", encoding="utf-8")
    config = generator.load_config_file(config_file)
    compose_file = docker_dir / "docker-compose.yml"
    compose_file.write_text(generator.generate_docker_compose(config), encoding="utf-8")
    compose = yaml.safe_load(compose_file.read_text(encoding="utf-8"))

    assert compose["name"] == "kohakuhub"
    assert compose["services"]["hub-api"]["build"] == {
        "context": "..",
        "dockerfile": "docker/Dockerfile",
    }
    assert compose["services"]["hub-web"]["build"]["dockerfile"] == "docker/Dockerfile.web"
    assert credentials.find_credentials_path_from_docker_compose(compose_file) == (
        root / "hub-meta" / "hub-api" / "credentials.env"
    )
