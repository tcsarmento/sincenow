package app.contador.common;

import java.util.List;

/** Corpo padrão de erro. `codes` lista as violações de validação; `details` carrega, por exemplo, o estado atual em um 409. */
public record ApiError(String code, List<String> codes, Object details) {}
