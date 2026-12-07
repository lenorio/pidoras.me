if [ "${USER:-}" = guest ] && [ -n "${BASH_VERSION:-}" ]; then
    export PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
    export PS1='\[\e[38;5;149m\]\u@\H\[\e[0m\]:\[\e[38;5;151m\]\w\[\e[0m\]\$ '
    export HISTFILESIZE=1000
    export LESS=-R
    shopt -s checkwinsize
    alias ls='ls --color=auto'
    printf '\033[2J\033[H\033]777;pidoras-ready\007'
    printf '\033[1;38;5;149mLENORIO\033[0m\n'
    printf 'Фулстек-разработчик · пишу код и занимаюсь дизайном.\n\n'
    printf 'Ссылки: links   Проекты: projects   Файлы: ~/shared\n\n'
elif [ "${USER:-}" = root ] && [ -n "${BASH_VERSION:-}" ]; then
    export PS1='\[\e[38;5;217m\]\u@\H\[\e[0m\]:\w\$ '
    shopt -s checkwinsize
fi
